import assert from "node:assert/strict";
import test from "node:test";
import { createNotificationHandlers } from "@/lib/notificationApi";
import { createWalletHandler } from "@/lib/walletApi";
import { NotificationService } from "@/services/notification.service";
import { WalletService } from "@/services/wallet.service";
import type {
  NotificationActor, NotificationQuery, NotificationRecord, NotificationRepositoryPort,
} from "@/types/notification.types";
import type {
  WalletAccountRecord, WalletActor, WalletFinancialRecord, WalletQuery, WalletReadRepository,
} from "@/types/wallet.types";

const userId = "a".repeat(24);
const foreignId = "b".repeat(24);
const notificationId = "c".repeat(24);
const studentId = "64-12345";
const notificationActor: NotificationActor = { userId, role: "advisingStudent", accountStatus: "active" };
const walletActor: WalletActor = { ...notificationActor };

function notificationRecord(overrides: Partial<NotificationRecord> = {}): NotificationRecord {
  return {
    id: notificationId,
    recipientId: userId,
    title: "Schedule ready",
    message: "Your schedule is ready.",
    category: "schedule",
    actionUrl: "/student/schedule",
    isRead: false,
    createdAt: new Date("2026-10-09T10:00:00.000Z"),
    readAt: null,
    ...overrides,
  };
}

function notificationRepository(overrides: Partial<NotificationRepositoryPort> = {}): NotificationRepositoryPort {
  return {
    findPage: async () => [notificationRecord()],
    countUnread: async () => 1,
    markRead: async (_owner, _id, now) => notificationRecord({ isRead: true, readAt: now }),
    findRecipient: async () => null,
    publishOnce: async () => notificationRecord(),
    ...overrides,
  };
}

test("requirement 5 lists only through the signed recipient and binds pagination to that recipient", async () => {
  let queriedOwner = "";
  const service = new NotificationService(notificationRepository({
    findPage: async owner => { queriedOwner = owner; return [notificationRecord(), notificationRecord({ id: foreignId })]; },
  }));
  const query: NotificationQuery = { limit: 1, status: "all" };
  const feed = await service.listOwn(notificationActor, query);
  assert.equal(queriedOwner, userId);
  assert.equal(feed.items.length, 1);
  assert.equal(feed.unreadCount, 1);
  const cursor = JSON.parse(Buffer.from(feed.nextCursor!, "base64url").toString("utf8"));
  assert.equal(cursor.recipientId, userId);
  await assert.rejects(service.listOwn(notificationActor, {
    ...query,
    cursor: { ...cursor, recipientId: foreignId },
  }));
});
test("requirement 5 mark-read passes both owner and notification ID", async () => {
  let owner = "";
  let id = "";
  const service = new NotificationService(notificationRepository({
    markRead: async (nextOwner, nextId, now) => {
      owner = nextOwner;
      id = nextId;
      return notificationRecord({ isRead: true, readAt: now });
    },
    countUnread: async () => 0,
  }));
  const result = await service.markOwnRead(notificationActor, notificationId, new Date("2026-10-09T11:00:00.000Z"));
  assert.equal(owner, userId);
  assert.equal(id, notificationId);
  assert.equal(result.item.isRead, true);
  assert.equal(result.unreadCount, 0);
});

test("requirement 5 HTTP mutation rejects cross-site requests before persistence", async () => {
  let writes = 0;
  const service = new NotificationService(notificationRepository({
    markRead: async () => { writes += 1; return notificationRecord(); },
  }));
  const handlers = createNotificationHandlers(async () => notificationActor, service);
  const response = await handlers.PATCH(new Request(`http://localhost/api/notifications/${notificationId}/read`, {
    method: "PATCH",
    headers: { origin: "https://attacker.example", host: "localhost", "sec-fetch-site": "cross-site" },
  }), { params: Promise.resolve({ id: notificationId }) });
  assert.equal(response.status, 403);
  assert.equal(writes, 0);
});

function walletAccount(overrides: Partial<WalletAccountRecord> = {}): WalletAccountRecord {
  return { id: userId, role: "advisingStudent", accountStatus: "active", studentId, walletBalance: 1400, ...overrides };
}

function walletRecord(overrides: Partial<WalletFinancialRecord> = {}): WalletFinancialRecord {
  return {
    id: notificationId,
    studentId,
    recordType: "payment",
    settlementOption: "wallet",
    currency: "EGP",
    status: "paid",
    amount: 3600,
    createdAt: new Date("2026-10-09T10:00:00.000Z"),
    referenceNumber: "TXN-001",
    extraHoursRequestId: null,
    resultingWalletBalance: 1400,
    ...overrides,
  };
}

function walletRepository(overrides: Partial<WalletReadRepository> = {}): WalletReadRepository {
  return {
    findAccount: async () => walletAccount(),
    findMovements: async () => [walletRecord()],
    ...overrides,
  };
}

test("requirement 89 returns persisted balance and credit/debit ledger details for the owner", async () => {
  let queriedStudent = "";
  const service = new WalletService(walletRepository({
    findMovements: async owner => {
      queriedStudent = owner;
      return [walletRecord(), walletRecord({
        id: foreignId,
        recordType: "refund",
        amount: 3600,
        referenceNumber: "REF-001",
        resultingWalletBalance: 5000,
      })];
    },
  }));
  const page = await service.getOwnWallet(walletActor, { limit: 20 });
  assert.equal(queriedStudent, studentId);
  assert.deepEqual(page.balance, { state: "available", amount: 1400 });
  assert.equal(page.history.state, "available");
  assert.deepEqual(page.history.items.map(item => item.direction), ["debit", "credit"]);
  assert.equal(page.history.items[1].resultingBalance, 5000);
});

test("requirement 89 rejects other roles and account-bound cursor reuse", async () => {
  const service = new WalletService(walletRepository());
  await assert.rejects(service.getOwnWallet({ ...walletActor, role: "normalStudent" }, { limit: 20 }));
  const query: WalletQuery = {
    limit: 20,
    cursor: { version: 1, userId: foreignId, studentId, createdAt: "2026-10-09T10:00:00.000Z", id: notificationId },
  };
  await assert.rejects(service.getOwnWallet(walletActor, query));
});

test("requirement 89 HTTP endpoint rejects caller-selected owners and is private", async () => {
  const handler = createWalletHandler(async () => walletActor, new WalletService(walletRepository()));
  const response = await handler(new Request(`http://localhost/api/wallet/me?studentId=${studentId}`));
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("vary"), "Cookie");
});
