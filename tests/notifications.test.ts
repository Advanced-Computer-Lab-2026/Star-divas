import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { USER_ROLES, type UserRole } from "@/constants";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { createNotificationHandlers } from "@/lib/notificationApi";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { NotificationService, NotificationAuthenticationError, NotificationCursorError } from "@/services/notification.service";
import type { NotificationActor, NotificationQuery, NotificationRecord, NotificationRepositoryPort } from "@/types/notification.types";
import { notificationPublishSchema, notificationQuerySchema } from "@/validators/notification.validator";
import { safeNotificationActionUrl } from "@/utils/notification.utils";
import { navigationForRole } from "@/utils/navigation.utils";
import NotificationList from "@/components/notifications/notificationList";
import { proxy } from "@/proxy";

process.env.SESSION_SECRET = "notifications-unit-test-secret";
const owner = "000000000000000000000001";
const other = "000000000000000000000002";
const id = "000000000000000000000101";
const date = new Date("2026-10-09T10:00:00.000Z");
const actor: NotificationActor = { userId: owner, role: "advisingStudent", accountStatus: "active" };
const row = (overrides: Partial<NotificationRecord> = {}): NotificationRecord => ({
  id, recipientId: owner, title: "Schedule ready", message: "Review your schedule.", category: "schedule",
  actionUrl: "/student/schedule", isRead: false, createdAt: date, readAt: null, ...overrides,
});

function fixture() {
  const calls: unknown[][] = [];
  let records = [row()];
  let marked: NotificationRecord | null = row({ isRead: true, readAt: date });
  const repository: NotificationRepositoryPort = {
    async findPage(recipientId, query) { calls.push(["page", recipientId, query]); return records; },
    async countUnread(recipientId) { calls.push(["count", recipientId]); return 7; },
    async markRead(recipientId, itemId, now) { calls.push(["read", recipientId, itemId, now]); return marked; },
    async findRecipient() { throw new Error("Unexpected publisher lookup"); },
    async publishOnce() { throw new Error("Unexpected publisher write"); },
  };
  const service = new NotificationService(repository);
  return { calls, repository, service, setRecords: (value: NotificationRecord[]) => { records = value; },
    setMarked: (value: NotificationRecord | null) => { marked = value; },
    handlers: (viewer: NotificationActor | null = actor) => createNotificationHandlers(async () => viewer, service) };
}

const query = (): NotificationQuery => ({ limit: 20, status: "all" });
const get = (suffix = "") => new Request("http://localhost/api/notifications" + suffix);
const patch = (headers: Record<string, string> = { origin: "http://localhost" }, body?: string) =>
  new Request("http://localhost/api/notifications/" + id + "/read", { method: "PATCH", headers, ...(body === undefined ? {} : { body }) });
const context = (itemId = id) => ({ params: Promise.resolve({ id: itemId }) });

for (const role of USER_ROLES) {
  test(role + " receives only the notification DTO and gets a navigation entry", async () => {
    const f = fixture();
    const result = await f.service.listOwn({ ...actor, role }, query());
    assert.equal(result.unreadCount, 7);
    assert.equal(result.items.length, 1);
    assert.deepEqual(Object.keys(result.items[0]).sort(), ["actionUrl", "category", "createdAt", "id", "isRead", "message", "readAt", "title"]);
    assert.deepEqual(f.calls[0], ["page", owner, query()]);
    assert.equal(result.items[0].actionUrl, role.endsWith("Student") ? "/student/schedule" : null);
    assert.ok(navigationForRole(role, "/notifications").links.some(link => link.href === "/notifications"));
    const token = createSessionToken(owner, new Date(Date.now() + 60000), undefined, role);
    assert.equal(proxy(new NextRequest("http://localhost/notifications", { headers: { cookie: SESSION_COOKIE_NAME + "=" + token } })).headers.get("location"), null);
  });
}

test("notification authentication fails before any query for inactive, missing or malformed actors", async () => {
  const f = fixture();
  for (const viewer of [null, { ...actor, accountStatus: "inactive" as const }, { ...actor, userId: "invalid" }, { ...actor, role: "unknown" as UserRole }]) {
    await assert.rejects(f.service.listOwn(viewer, query()), NotificationAuthenticationError);
    await assert.rejects(f.service.markOwnRead(viewer, id), NotificationAuthenticationError);
  }
  assert.equal(f.calls.length, 0);
});

test("notification cursors keep equal-time ID ordering and bind account and filters", async () => {
  const f = fixture();
  f.setRecords([row(), row({ id: "000000000000000000000100" })]);
  const page = await f.service.listOwn(actor, { limit: 1, status: "unread", category: "schedule" });
  assert.equal(page.items.length, 1);
  const parsed = notificationQuerySchema.parse({ cursor: page.nextCursor, limit: "1", status: "unread", category: "schedule" });
  assert.equal(parsed.cursor?.id, id);
  assert.equal(parsed.cursor?.createdAt, date.toISOString());
  for (const modified of [
    { ...parsed, status: "read" as const }, { ...parsed, category: "system" as const },
    { ...parsed, cursor: { ...parsed.cursor!, recipientId: other } },
  ]) await assert.rejects(f.service.listOwn(actor, modified), NotificationCursorError);
  f.setRecords([]);
  assert.deepEqual(await f.service.listOwn(actor, query()), { items: [], nextCursor: null, unreadCount: 7 });
});

test("notification HTTP accepts private reads and rejects selectors, oversized pages and malformed cursors", async () => {
  const { GET } = fixture().handlers();
  const response = await GET(get());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("vary"), "Cookie");
  for (const suffix of ["?recipientId=" + other, "?userId=" + other, "?limit=0", "?limit=51", "?limit=-1",
    "?limit=1.5", "?limit=2&limit=3", "?category=unknown", "?status=unknown", "?cursor=%",
    "?cursor=" + Buffer.from('{"version":1}').toString("base64url")]) {
    assert.equal((await GET(get(suffix))).status, 400, suffix);
  }
  assert.equal((await fixture().handlers(null).GET(get())).status, 401);
});

test("mark-read sends only authenticated ownership and maps unknown/foreign records to the same 404", async () => {
  const f = fixture();
  const { PATCH } = f.handlers();
  assert.equal((await PATCH(patch(), context())).status, 200);
  assert.equal(f.calls[0][1], owner);
  assert.equal(f.calls[0][2], id);
  f.setMarked(null);
  for (const itemId of [id, "000000000000000000000999"]) {
    const response = await PATCH(patch(), context(itemId));
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Notification not found." });
  }
});

test("mark-read requires same origin, rejects caller payloads and accepts Next's empty request stream", async () => {
  const { PATCH } = fixture().handlers();
  const rejectedHeaders: Record<string, string>[] = [{}, { origin: "null" }, { origin: "https://foreign.example" },
    { origin: "http://localhost", "sec-fetch-site": "cross-site" }];
  for (const headers of rejectedHeaders) {
    assert.equal((await PATCH(patch(headers), context())).status, 403);
  }
  assert.equal((await PATCH(patch({ origin: "http://localhost" }, '{"isRead":false}'), context())).status, 400);
  assert.equal((await PATCH(patch(), context("not-an-id"))).status, 400);
  const emptyStream = new Request("http://localhost/api/notifications/" + id + "/read", {
    method: "PATCH", headers: { origin: "http://localhost" },
    body: new ReadableStream({ start(controller) { controller.close(); } }), duplex: "half",
  } as RequestInit);
  assert.equal((await PATCH(emptyStream, context())).status, 200);
  const lan = new Request("http://localhost:3001/api/notifications/" + id + "/read", {
    method: "PATCH", headers: { origin: "http://192.168.1.16:3001", host: "192.168.1.16:3001" },
  });
  assert.equal((await PATCH(lan, context())).status, 200);
});

test("notification failures never become an empty feed or expose diagnostic content", async t => {
  t.mock.method(console, "error", () => {});
  for (const error of [new DatabaseConfigurationError(), new DatabaseConnectionError("SECRET_URI"), new Error("SECRET_RECORD")]) {
    const handlers = createNotificationHandlers(async () => { throw error; }, fixture().service);
    for (const response of [await handlers.GET(get()), await handlers.PATCH(patch(), context())]) {
      assert.equal(response.status, error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError ? 503 : 500);
      assert.equal((await response.text()).includes("SECRET"), false);
    }
  }
});

test("notification links reject unsafe paths and respect the specific wallet role rule", () => {
  for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "/api/auth/logout",
    "/profile/../../api/auth/logout", "/%2f%2fevil.example", "/student/%5c", "/profile\n",
    "javascript:alert(1)", "/unknown", "/profile/%252f", "/profile/%00"]) {
    assert.equal(safeNotificationActionUrl(value), null, value);
  }
  assert.equal(safeNotificationActionUrl("/student/wallet", "normalStudent"), null);
  assert.equal(safeNotificationActionUrl("/student/wallet", "advisingStudent"), "/student/wallet");
  assert.equal(safeNotificationActionUrl("/profile?tab=details#account", "advisor"), "/profile?tab=details#account");
});

test("publisher input requires stable event identity and bounded plain text", () => {
  const valid = { recipientId: owner, eventKey: "schedule:1:ready", category: "schedule", title: " Ready ", message: "Open your schedule." };
  assert.equal(notificationPublishSchema.parse(valid).title, "Ready");
  for (const changes of [{ eventKey: "" }, { recipientId: "bad" }, { category: "other" },
    { title: "x".repeat(161) }, { message: "x".repeat(4001) }, { actionUrl: "/api/auth/logout" }, { callerRole: "administrator" }]) {
    assert.equal(notificationPublishSchema.safeParse({ ...valid, ...changes }).success, false);
  }
});

test("notification rendering escapes text and never marks read during rendering", async () => {
  let writes = 0;
  const f = fixture();
  f.setRecords([row({ title: "<script>bad()</script>", message: "<img src=x onerror=bad()>", actionUrl: "https://evil.example" })]);
  const { items } = await f.service.listOwn(actor, query());
  const markup = renderToStaticMarkup(createElement(NotificationList, { items, pendingId: null, onMarkRead: () => { writes++; } }));
  assert.equal(writes, 0);
  assert.ok(markup.includes("&lt;script&gt;"));
  assert.equal(markup.includes("<script>"), false);
  assert.equal(markup.includes("https://evil.example"), false);
  assert.ok(markup.includes("Unread"));
  assert.ok(markup.includes("Mark as read"));
});
