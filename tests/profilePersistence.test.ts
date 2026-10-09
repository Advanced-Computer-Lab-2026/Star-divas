import assert from "node:assert/strict";
import test from "node:test";
import type { NotificationActor } from "@/types/notification.types";
import type { WalletActor } from "@/types/wallet.types";

// Explicit opt-in; never reads .env.local or accepts an Atlas/shared database.
const uri = process.env.PROFILE_TEST_MONGODB_URI;
test("Profile persistence against an isolated local MongoDB", { skip: !uri }, async t => {
  const target = new URL(uri!);
  assert.equal(target.protocol, "mongodb:");
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname));
  assert.match(target.pathname, /^\/acl_profile_integration_[a-z0-9_-]+$/);
  assert.equal(target.username, "");
  process.env.MONGODB_URI = uri!;

  const { default: mongoose } = await import("mongoose");
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { Notification } = await import("@/models/Notification");
  const { FinancialRecord } = await import("@/models/FinancialRecord");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const { walletRepository } = await import("@/repositories/wallet.repository");
  const { NotificationService } = await import("@/services/notification.service");
  const { NotificationPublisherService } = await import("@/services/notificationPublisher.service");
  const { WalletService } = await import("@/services/wallet.service");
  const { notificationQuerySchema } = await import("@/validators/notification.validator");
  const { walletQuerySchema } = await import("@/validators/wallet.validator");
  const { Types } = mongoose;
  const owner = new Types.ObjectId();
  const other = new Types.ObjectId();
  const ids = [owner, other];
  const students = ["98-90101", "98-90102"];
  const viewer: NotificationActor & WalletActor = { userId: String(owner), role: "advisingStudent", accountStatus: "active" };
  const notifications = new NotificationService(notificationRepository);
  const publisher = new NotificationPublisherService(notificationRepository);
  const wallet = new WalletService(walletRepository);
  const now = new Date("2026-10-09T10:00:00.000Z");
  await connectToDatabase();
  t.after(() => mongoose.disconnect());
  assert.equal(await User.countDocuments({ studentId: { $in: students } }), 0, "Fixture IDs must not already exist");
  assert.equal(await FinancialRecord.countDocuments({ studentId: { $in: students } }), 0, "Fixture history must not already exist");
  assert.equal(await FinancialRecord.countDocuments({ referenceNumber: /^TEST-/ }), 0, "Fixture references must not already exist");
  // These operations are confined to the URI-guarded disposable database.
  await Notification.init();
  await FinancialRecord.createIndexes();
  try {
    await User.insertMany(ids.map((id, index) => ({
      _id: id, fullName: "Persistence Fixture " + index,
      email: "persistence." + String(id) + "@student.guc.edu.eg", passwordHash: "not-a-login-password",
      role: "advisingStudent", accountStatus: "active", studentId: students[index], walletBalance: index ? 75 : 5000,
    })));
    await Notification.insertMany(Array.from({ length: 26 }, (_, index) => ({
      recipientId: index === 25 ? other : owner,
      recipientEmail: "fixture@student.guc.edu.eg", recipientRole: "advisingStudent",
      title: "Update " + index, message: "Fixture message", category: index % 2 ? "system" : "schedule",
      isRead: index < 3, readAt: index < 3 ? now : null, createdAt: now,
    })));

    await t.test("notification feed paginates tied timestamps without duplicates or another recipient", async () => {
      let cursor: string | null = null;
      const seen: string[] = [];
      do {
        const page = await notifications.listOwn(viewer, notificationQuerySchema.parse({ limit: "7", ...(cursor ? { cursor } : {}) }));
        assert.ok(page.items.length <= 7);
        assert.equal(page.unreadCount, 22);
        seen.push(...page.items.map(item => item.id));
        cursor = page.nextCursor;
      } while (cursor);
      const expected = await Notification.find({ recipientId: owner }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
      assert.deepEqual(seen, expected.map(record => String(record._id)));
      assert.equal(new Set(seen).size, 25);
      const filtered = await notifications.listOwn(viewer, { limit: 50, status: "unread", category: "schedule" });
      assert.equal(filtered.items.length, 11);
      assert.ok(filtered.items.every(item => item.category === "schedule" && !item.isRead));
      assert.equal(filtered.unreadCount, 22);
    });

    await t.test("concurrent mark-read persists once and cannot touch another recipient", async () => {
      const first = await Notification.findOne({ recipientId: owner, isRead: false }).lean();
      const results = await Promise.all(Array.from({ length: 8 }, (_, index) =>
        notifications.markOwnRead(viewer, String(first!._id), new Date(now.getTime() + index * 1000))));
      const saved = await Notification.findById(first!._id).lean();
      assert.equal(saved!.isRead, true);
      assert.ok(results.every(result => result.item.readAt === saved!.readAt!.toISOString()));
      const repeat = await notifications.markOwnRead(viewer, String(first!._id), new Date(now.getTime() + 60000));
      assert.equal(repeat.item.readAt, saved!.readAt!.toISOString());
      const foreign = await Notification.findOne({ recipientId: other }).lean();
      await assert.rejects(notifications.markOwnRead(viewer, String(foreign!._id)), /Notification not found/);
      assert.equal((await Notification.findById(foreign!._id).lean())!.isRead, false);
    });

    await t.test("publisher deduplicates concurrent deliveries without rewriting read content", async () => {
      const input = { recipientId: String(owner), eventKey: "test-event:concurrent", category: "system", title: "First title", message: "First message", actionUrl: "/profile" };
      const deliveries = await Promise.all(Array.from({ length: 8 }, () => publisher.publish(input)));
      assert.equal(new Set(deliveries.map(result => result.id)).size, 1);
      const first = await Notification.findById(deliveries[0].id).lean();
      await notifications.markOwnRead(viewer, deliveries[0].id, now);
      const afterRead = await Notification.findById(deliveries[0].id).lean();
      await publisher.publish({ ...input, title: "Retry must not overwrite" });
      const afterRetry = await Notification.findById(deliveries[0].id).lean();
      assert.equal(afterRetry!.title, "First title");
      assert.equal(afterRetry!.createdAt.getTime(), first!.createdAt.getTime());
      assert.equal(afterRetry!.updatedAt.getTime(), afterRead!.updatedAt.getTime());
      assert.equal(afterRetry!.readAt!.getTime(), now.getTime());
      assert.equal(await Notification.countDocuments({ recipientId: owner, eventKey: input.eventKey }), 1);
      const secondRecipient = await publisher.publish({ ...input, recipientId: String(other) });
      assert.notEqual(secondRecipient.id, deliveries[0].id);
      await assert.rejects(publisher.publish({ ...input, recipientId: String(new Types.ObjectId()) }), /recipient does not exist/);
      await assert.rejects(publisher.publish({ ...input, eventKey: "forbidden-link", actionUrl: "/admin/terms" }), /unavailable to the recipient/);
    });

    await t.test("wallet indexes enforce unique references and reads only effective owned movements", async () => {
      const common = {
        studentId: students[0], currency: "EGP", settlementOption: "wallet", status: "paid", amount: 20,
        resultingWalletBalance: 1400, extraHoursRequestId: new Types.ObjectId(), createdAt: now,
      } as const;
      const eligible = await FinancialRecord.insertMany(Array.from({ length: 24 }, (_, index) => ({
        ...common, recordType: index % 2 ? "payment" : "refund", status: index % 3 ? "paid" : "refunded",
        referenceNumber: "TEST-VALID-" + index,
      })));
      await FinancialRecord.insertMany([
        { ...common, recordType: "walletCredit", referenceNumber: "TEST-CREDIT-ALIAS" },
        { ...common, recordType: "walletDebit", referenceNumber: "TEST-DEBIT-ALIAS" },
        { ...common, recordType: "payment", settlementOption: "gateway", referenceNumber: "TEST-GATEWAY" },
        { ...common, recordType: "deferredCharge", settlementOption: "installment", status: "deferred", referenceNumber: "TEST-DEFERRED" },
        { ...common, recordType: "payment", status: "failed", referenceNumber: "TEST-FAILED" },
        { ...common, recordType: "payment", status: "cancelled", referenceNumber: "TEST-CANCELLED" },
        { ...common, recordType: "refund", studentId: students[1], referenceNumber: "TEST-FOREIGN" },
      ]);
      await assert.rejects(FinancialRecord.create({ ...common, recordType: "payment", referenceNumber: eligible[0].referenceNumber }),
        (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === 11000);
      let cursor: string | null = null;
      const seen: string[] = [];
      do {
        const page = await wallet.getOwnWallet(viewer, walletQuerySchema.parse({ limit: "7", ...(cursor ? { cursor } : {}) }));
        assert.deepEqual(page.balance, { state: "available", amount: 5000 });
        assert.ok(page.history.items.length <= 7);
        assert.ok(page.history.items.every(item => item.resultingBalance === 1400));
        seen.push(...page.history.items.map(item => item.referenceNumber));
        cursor = page.history.nextCursor;
      } while (cursor);
      assert.equal(seen.length, 26);
      assert.equal(new Set(seen).size, 26);
      assert.ok(seen.every(reference => reference.startsWith("TEST-VALID-") || reference.endsWith("ALIAS")));
    });

    await t.test("wallet reads preserve all financial data and distinguish missing balance from zero", async () => {
      const before = await FinancialRecord.find({ studentId: students[0] }).sort({ _id: 1 }).lean();
      await wallet.getOwnWallet(viewer, { limit: 20 });
      assert.deepEqual(await FinancialRecord.find({ studentId: students[0] }).sort({ _id: 1 }).lean(), before);
      await User.collection.updateOne({ _id: owner }, { $unset: { walletBalance: "" } });
      assert.deepEqual((await wallet.getOwnWallet(viewer, { limit: 20 })).balance, { state: "unavailable" });
      await User.collection.updateOne({ _id: owner }, { $set: { walletBalance: 0 } });
      assert.deepEqual((await wallet.getOwnWallet(viewer, { limit: 20 })).balance, { state: "available", amount: 0 });
    });
  } finally {
    await Notification.deleteMany({ recipientId: { $in: ids } });
    await FinancialRecord.deleteMany({ studentId: { $in: students } });
    await User.deleteMany({ _id: { $in: ids } });
  }
});
