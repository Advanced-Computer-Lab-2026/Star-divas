import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";
import type { PaymentRepository, PaymentStore, PaymobPort, PaymobTransaction } from "@/types/extraHoursPayment.types";

const executable = process.env.EXTRA_HOURS_PAYMENT_TEST_MONGOD;
test("wallet/Paymob settlement, attribution and refund on a disposable local replica set", { skip: !executable, timeout: 180000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "acl-extra-hours-payment-"));
  const port = await new Promise<number>((accept, reject) => {
    const server = createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => {
      const address = server.address(); if (!address || typeof address === "string") return reject(new Error("No fixture port"));
      server.close(() => accept(address.port));
    });
  });
  const mongod = spawn(executable!, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port), "--replSet", "extraHoursPayments", "--quiet"], { windowsHide: true, stdio: "ignore" });
  let startError: Error | undefined; mongod.on("error", error => { startError = error; });
  const uri = `mongodb://127.0.0.1:${port}/acl_extra_hours_payment_test?directConnection=true`;
  process.env.MONGODB_URI = uri;
  const { MongoClient, ObjectId } = await import("mongodb");
  const { default: mongoose } = await import("mongoose");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 500 });
  t.after(async () => {
    await mongoose.disconnect(); await client.close();
    if (mongod.exitCode === null && mongod.signalCode === null && !startError) {
      const stopped = new Promise<void>(accept => mongod.once("exit", () => accept())); mongod.kill(); await stopped;
    }
    const target = resolve(directory);
    assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.split(sep).at(-1)?.startsWith("acl-extra-hours-payment-"));
    await rm(target, { recursive: true, force: true });
  });
  for (let attempt = 0; ; attempt++) {
    if (startError) throw startError;
    try { await client.connect(); break; } catch (error) { if (attempt >= 40) throw error; await new Promise(accept => setTimeout(accept, 250)); }
  }
  await client.db("admin").command({ replSetInitiate: { _id: "extraHoursPayments", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  for (let attempt = 0; ; attempt++) {
    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) break;
    assert.ok(attempt < 80); await new Promise(accept => setTimeout(accept, 250));
  }
  const db = client.db();
  const { FinancialRecord } = await import("@/models/FinancialRecord");
  const { Schedule } = await import("@/models/Schedule");
  const { connectToDatabase } = await import("@/lib/db");
  const { ExtraHoursPaymentRepository } = await import("@/repositories/extraHoursPayment.repository");
  const { ExtraHoursPaymentService } = await import("@/services/extraHoursPayment.service");
  const { ScheduleSlotAssignmentRepository } = await import("@/repositories/scheduleSlotAssignment.repository");
  const { ExtraHoursFinancialReversalMongoRepository } = await import("@/repositories/extraHoursFinancialReversal.repository");
  await connectToDatabase(); await FinancialRecord.createIndexes(); await Schedule.init();
  await db.collection("extra_hours_payment_attempts").createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "number" } } });
  const owner = new ObjectId(), term = new ObjectId(), course = new ObjectId();
  const studentId = "98-90401";
  await db.collection("users").insertOne({ _id: owner, studentId, role: "advisingStudent", accountStatus: "active", walletBalance: 5000,
    fullName: "Payment Fixture", email: "payment.fixture@student.guc.edu.eg", passwordHash: "not-a-password" });
  await db.collection("terms").insertOne({ _id: term, academicYear: "2026/2027", season: "Winter" });
  await db.collection("courses").insertOne({ _id: course, code: "CSEN 901", title: "Payment fixture course", creditHours: 2 });
  const base = { studentId, term, academicYear: "2026/2027", season: "Winter", requestedHours: 2,
    courses: [{ courseId: course, code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600 }], totalCost: 1600,
    coordinatorDecision: "approved", paymentChoice: "payNow", paymentChoiceVersion: 1, settlementStatus: "awaitingPaymentChoice",
    submittedAt: new Date(), resolvedAt: new Date() };
  const requests = db.collection("extra_hours_requests");
  async function newRequest() { const _id = new ObjectId(); await requests.insertOne({ ...base, _id }); return String(_id); }
  const actor = { userId: String(owner), role: "advisingStudent" as const, accountStatus: "active" as const };
  let orderId = 1000;
  const provider: PaymobPort = { assertConfigured() {}, async create() { return { orderId: ++orderId, checkoutUrl: "https://accept.paymob.com/unifiedcheckout/?fixture" }; } };
  const repository = new ExtraHoursPaymentRepository();
  const service = new ExtraHoursPaymentService(repository, provider);
  const id = await newRequest();
  const blockedAssignment = new ScheduleSlotAssignmentRepository();
  await assert.rejects(blockedAssignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter",
    courseCode: "CSEN 901", courseCreditHours: 2, newSlots: [{ courseCode: "CSEN 901", slotId: "UNPAID", type: "lecture", day: "Saturday", startTime: "09:00", endTime: "10:00", room: "Test" }] }));
  const replayed = await Promise.all([service.wallet(actor, id, 1), service.wallet(actor, id, 1)]);
  assert.equal(replayed[0].reference, replayed[1].reference);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 3400);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(id) }), 1);
  const paid = await requests.findOne({ _id: new ObjectId(id) });
  assert.ok(paid?.activatedAt instanceof Date); assert.equal(paid?.settlementStatus, "paid");
  const poisoned: PaymentRepository = { bindOrder: (...args) => repository.bindOrder(...args), transaction: work => repository.transaction(store => {
    const failing = Object.create(store) as PaymentStore;
    failing.settle = async () => { throw new Error("Injected transaction failure after debit and insert"); };
    return work(failing);
  }) };
  const failingId = await newRequest();
  await assert.rejects(new ExtraHoursPaymentService(poisoned, provider).wallet(actor, failingId, 1));
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 3400);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(failingId) }), 0);
  const first = await newRequest(), second = await newRequest();
  await db.collection("users").updateOne({ _id: owner }, { $set: { walletBalance: 2000 } }); // Explicit synthetic concurrency balance.
  const raced = await Promise.allSettled([service.wallet(actor, first, 1), service.wallet(actor, second, 1)]);
  assert.equal(raced.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 400);
  // Gateway claim excludes wallet and cannot activate before verified confirmation.
  const gatewayId = await newRequest();
  await service.checkout(actor, gatewayId, 1, "+201000000000");
  await assert.rejects(service.wallet(actor, gatewayId, 1));
  const transaction: PaymobTransaction = { id: 8001, order: { id: orderId }, amount_cents: 160000, currency: "EGP", integration_id: 42,
    success: true, pending: false, is_auth: false, is_capture: false, is_refunded: false, is_voided: false, is_standalone_payment: true,
    error_occured: false, has_parent_transaction: false };
  await assert.rejects(service.processVerifiedTransaction({ ...transaction, amount_cents: 1 }));
  await service.processVerifiedTransaction(transaction); await service.processVerifiedTransaction(transaction);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(gatewayId) }), 1);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 400);
  // Keep just one active request for the course so assignment attribution is unambiguous.
  await requests.updateMany({ _id: { $nin: [new ObjectId(gatewayId)] } }, { $set: { coordinatorDecision: "withdrawn" } });
  const offering = new ObjectId();
  const slot = { courseCode: "CSEN 901", slotId: "PAYMENT-L-1", type: "lecture" as const, day: "Saturday" as const, startTime: "09:00", endTime: "10:00", room: "Test" };
  await db.collection("course_offerings").insertOne({ _id: offering, term, courseCode: slot.courseCode, isPublished: true,
    slots: [{ ...slot, groupNumber: 1, maxCapacity: 5, assignedCount: 0, remainingCapacity: 5 },
      { ...slot, slotId: "PAYMENT-L-2", groupNumber: 2, maxCapacity: 5, assignedCount: 0, remainingCapacity: 5 }] });
  const assignment = new ScheduleSlotAssignmentRepository();
  await assignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter", courseCode: slot.courseCode, courseCreditHours: 2, newSlots: [slot] });
  const schedule = await db.collection("schedules").findOne({ studentId, term });
  assert.equal(String(schedule?.assignedSlots[0].extraHoursRequestId), gatewayId);
  await assignment.commitChangeSlot({ studentId, termId: String(term), courseCode: slot.courseCode, oldSlotId: slot.slotId,
    newSlot: { ...slot, slotId: "PAYMENT-L-2" } });
  assert.equal(String((await db.collection("schedules").findOne({ studentId, term }))?.assignedSlots[0].extraHoursRequestId), gatewayId);
  const gatewayRequest = await requests.findOne({ _id: new ObjectId(gatewayId) });
  const reversal = new ExtraHoursFinancialReversalMongoRepository();
  await reversal.reverseRecord({ financialRecordId: String(gatewayRequest!.financialRecordId), actorId: new ObjectId().toHexString(),
    reason: "Isolated fixture refund", refundReference: "TEST-REFUND-" + gatewayId, now: new Date() });
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 2000);
  assert.equal((await db.collection("schedules").findOne({ studentId, term }))?.assignedSlots.length, 0);
  await service.processVerifiedTransaction(transaction);
  assert.equal((await requests.findOne({ _id: new ObjectId(gatewayId) }))?.settlementStatus, "refunded");
  await assert.rejects(assignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter", courseCode: slot.courseCode, courseCreditHours: 2, newSlots: [slot] }));
  // Real adapter contract tested with a stubbed HTTP transport; no external payment is sent.
  const { PaymobClient } = await import("@/lib/paymobClient");
  Object.assign(process.env, { PAYMOB_SECRET_KEY: "sk_test_fixture", PAYMOB_PUBLIC_KEY: "pk_test_fixture", PAYMOB_INTEGRATION_ID: "42",
    PAYMOB_HMAC_SECRET: "fixture-hmac", PAYMOB_APP_ORIGIN: "https://fixture.example.test" });
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://accept.paymob.com/v1/intention/");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.amount, 160000); assert.equal(body.currency, "EGP"); assert.equal(body.billing_data.phone_number, "+201000000000");
      assert.equal(body.notification_url, "https://fixture.example.test/api/payments/paymob/callback");
      return new Response(JSON.stringify({ intention_order_id: 9900, client_secret: "fixture-client-secret" }), { status: 201 });
    };
    const checkout = await new PaymobClient().create({ attemptId: gatewayId, amount: 1600, fullName: "Fixture Student", email: "fixture@student.guc.edu.eg", phone: "+201000000000" });
    assert.equal(checkout.orderId, 9900); assert.equal(new URL(checkout.checkoutUrl).origin, "https://accept.paymob.com");
  } finally { globalThis.fetch = originalFetch; }
  if (process.env.EXTRA_HOURS_PAYMENT_TEST_BROWSER === "1") {
    const { chromium } = await import("playwright");
    const { default: bcrypt } = await import("bcryptjs");
    const password = "Local-payment-fixture-only-123!";
    const email = "payment.fixture@student.guc.edu.eg";
    await db.collection("users").updateOne({ _id: owner }, { $set: { passwordHash: await bcrypt.hash(password, 4), walletBalance: 5000 } });
    const browserRequests = await Promise.all([newRequest(), newRequest(), newRequest()]);
    const appPort = port + 1;
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
      windowsHide: true, stdio: "ignore", env: { ...process.env, MONGODB_URI: uri, SESSION_SECRET: "isolated-wallet-browser-session-secret",
        ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "disabled", PAYMOB_SECRET_KEY: "", PAYMOB_PUBLIC_KEY: "", PAYMOB_HMAC_SECRET: "", PAYMOB_INTEGRATION_ID: "", PAYMOB_APP_ORIGIN: "" },
    });
    t.after(async () => { if (app.exitCode === null && app.signalCode === null) {
      const stopped = new Promise<void>(accept => app.once("exit", () => accept())); app.kill(); await stopped;
    } });
    const origin = `http://127.0.0.1:${appPort}`;
    for (let attempt = 0; ; attempt++) {
      try { await fetch(origin + "/login"); break; } catch (error) { if (attempt >= 50) throw error; await new Promise(accept => setTimeout(accept, 250)); }
    }
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    try {
      const context = await browser.newContext();
      assert.equal((await context.request.post(origin + "/api/auth/login", { data: { email, password } })).status(), 200);
      const page = await context.newPage();
      for (const [index, width] of [1280, 900, 390].entries()) {
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/student/extra-hours");
        const card = page.locator("article").filter({ hasText: browserRequests[index] });
        if (index === 0) {
          await card.getByRole("button", { name: "Paymob sandbox", exact: true }).click();
          await card.getByLabel("Billing phone number").fill("+201000000000");
          await card.getByRole("button", { name: "Continue to Paymob" }).click();
          await card.getByText("Paymob sandbox isn't configured.", { exact: false }).waitFor();
          await page.reload();
        }
        await card.getByRole("button", { name: "Wallet", exact: true }).click();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await card.getByRole("button", { name: "Confirm wallet payment", exact: true }).click();
        await card.getByText("Payment complete.", { exact: false }).waitFor();
        assert.equal(await card.getByRole("button", { name: "Confirm wallet payment" }).count(), 0);
      }
      await context.close();
    } finally { await browser.close(); }
    assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 200);
  }
});
