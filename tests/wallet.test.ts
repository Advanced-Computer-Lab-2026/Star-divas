import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { USER_ROLES, ROLE_HOME_PATHS } from "@/constants";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { createWalletHandler } from "@/lib/walletApi";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { WalletService, WalletAccessError, WalletAuthenticationError, WalletCursorError, WalletDataError } from "@/services/wallet.service";
import type { WalletAccountRecord, WalletActor, WalletFinancialRecord, WalletReadRepository } from "@/types/wallet.types";
import { walletQuerySchema } from "@/validators/wallet.validator";
import { formatWalletAmount, normalizeWalletAmount } from "@/utils/wallet.utils";
import { navigationForRole } from "@/utils/navigation.utils";
import WalletHistory from "@/components/wallet/walletHistory";
import WalletSummary from "@/components/wallet/walletSummary";
import { proxy } from "@/proxy";

process.env.SESSION_SECRET = "wallet-unit-test-secret";
const owner = "000000000000000000000001";
const other = "000000000000000000000002";
const actor: WalletActor = { userId: owner, role: "advisingStudent", accountStatus: "active" };
const row = (changes: Partial<WalletFinancialRecord> = {}): WalletFinancialRecord => ({
  id: "000000000000000000000101", studentId: "64-00001", recordType: "payment", settlementOption: "wallet",
  currency: "EGP", status: "paid", amount: 3600, createdAt: new Date("2026-10-09T10:00:00.000Z"),
  referenceNumber: "EXAMPLE-PAYMENT", extraHoursRequestId: "000000000000000000000301",
  resultingWalletBalance: 1400, ...changes,
});

function fixture() {
  let account: WalletAccountRecord | null = { id: owner, role: actor.role, accountStatus: "active", studentId: "64-00001", walletBalance: 5000 };
  let records = [row()];
  const calls: unknown[][] = [];
  const repository: WalletReadRepository = {
    async findAccount(id) { calls.push(["account", id]); return account; },
    async findMovements(studentId, query) { calls.push(["movements", studentId, query]); return records; },
  };
  const service = new WalletService(repository);
  return { service, calls, repository, account: () => account!,
    setAccount: (value: WalletAccountRecord | null) => { account = value; },
    setRecords: (value: WalletFinancialRecord[]) => { records = value; },
    handler: (viewer: WalletActor | null = actor) => createWalletHandler(async () => viewer, service) };
}

for (const role of USER_ROLES) {
  test(role + " has the correct wallet API, page and navigation access", async () => {
    const f = fixture();
    const response = await f.handler({ ...actor, role })(new Request("http://localhost/api/wallet/me"));
    assert.equal(response.status, role === "advisingStudent" ? 200 : 403);
    if (role !== "advisingStudent") assert.equal(f.calls.length, 0);
    assert.equal(navigationForRole(role, "/profile").links.some(link => link.href === "/student/wallet"), role === "advisingStudent");
    const token = createSessionToken(owner, new Date(Date.now() + 60000), undefined, role);
    const page = proxy(new NextRequest("http://localhost/student/wallet", { headers: { cookie: SESSION_COOKIE_NAME + "=" + token } }));
    assert.equal(page.headers.get("location"), role === "advisingStudent" ? null : "http://localhost" + ROLE_HOME_PATHS[role]);
  });
}

test("wallet uses stored balance independently of this page and projects only allowed movement fields", async () => {
  const f = fixture();
  Object.assign(f.account(), { passwordHash: "SECRET", academicRecord: "PRIVATE" });
  const data = await f.service.getOwnWallet(actor, { limit: 20 });
  assert.deepEqual(data.balance, { state: "available", amount: 5000 });
  assert.equal(data.history.items[0].resultingBalance, 1400);
  assert.equal(data.history.items[0].direction, "debit");
  assert.deepEqual(f.calls, [["account", owner], ["movements", "64-00001", { limit: 20 }]]);
  assert.equal(JSON.stringify(data).includes("SECRET"), false);
  assert.equal(JSON.stringify(data).includes("studentId"), false);
});

test("wallet maps credits/debits without rewriting a refunded original payment", async () => {
  const f = fixture();
  f.setRecords([
    row({ recordType: "refund", status: "refunded", resultingWalletBalance: 5000 }),
    row({ recordType: "payment", status: "refunded" }),
    row({ recordType: "walletCredit" }), row({ recordType: "walletDebit" }),
  ]);
  const data = await f.service.getOwnWallet(actor, { limit: 20 });
  assert.deepEqual(data.history.items.map(item => item.direction), ["credit", "debit", "credit", "debit"]);
  assert.deepEqual(data.history.items.map(item => item.amount), [3600, 3600, 3600, 3600]);
});

test("wallet distinguishes zero, empty, missing balance, missing student ID and missing historical balance", async () => {
  const f = fixture();
  f.account().walletBalance = 0;
  f.setRecords([]);
  assert.deepEqual(await f.service.getOwnWallet(actor, { limit: 20 }), {
    currency: "EGP", balance: { state: "available", amount: 0 }, history: { state: "available", items: [], nextCursor: null },
  });
  f.account().walletBalance = null;
  f.setRecords([row({ resultingWalletBalance: null })]);
  const partial = await f.service.getOwnWallet(actor, { limit: 20 });
  assert.deepEqual(partial.balance, { state: "unavailable" });
  assert.equal(partial.history.items[0].resultingBalance, null);
  for (const studentId of [null, "invalid"]) {
    f.account().studentId = studentId;
    f.calls.length = 0;
    assert.equal((await f.service.getOwnWallet(actor, { limit: 20 })).history.state, "unavailable");
    assert.equal(f.calls.length, 1);
  }
});

test("wallet rejects deleted, inactive, replaced and role-changed users", async () => {
  const f = fixture();
  const account = { ...f.account() };
  for (const value of [null, { ...account, accountStatus: "inactive" as const }, { ...account, id: other }]) {
    f.setAccount(value);
    await assert.rejects(f.service.getOwnWallet(actor, { limit: 20 }), WalletAuthenticationError);
  }
  f.setAccount({ ...account, role: "normalStudent" });
  await assert.rejects(f.service.getOwnWallet(actor, { limit: 20 }), WalletAccessError);
  await assert.rejects(f.service.getOwnWallet(null, { limit: 20 }), WalletAuthenticationError);
});

test("wallet refuses corrupt financial values and unrelated rows instead of fabricating amounts", async () => {
  const f = fixture();
  for (const changes of [
    { amount: -1 }, { amount: 0 }, { amount: NaN }, { amount: 1.234 }, { currency: "USD" },
    { resultingWalletBalance: -1 }, { resultingWalletBalance: Infinity }, { studentId: "64-99999" },
    { createdAt: new Date("invalid") }, { referenceNumber: "" }, { settlementOption: "gateway" },
    { status: "failed" as const }, { recordType: "deferredCharge" as const },
  ]) {
    f.setRecords([row(changes)]);
    await assert.rejects(f.service.getOwnWallet(actor, { limit: 20 }), WalletDataError);
  }
  f.account().walletBalance = -1;
  await assert.rejects(f.service.getOwnWallet(actor, { limit: 20 }), WalletDataError);
});

test("wallet cursor is stable for equal timestamps and bound to the current account/student ID", async () => {
  const f = fixture();
  f.setRecords([row(), row({ id: "000000000000000000000100" })]);
  const data = await f.service.getOwnWallet(actor, { limit: 1 });
  assert.equal(data.history.items.length, 1);
  const parsed = walletQuerySchema.parse({ limit: "1", cursor: data.history.nextCursor });
  assert.equal(parsed.cursor?.id, row().id);
  assert.equal(parsed.cursor?.createdAt, row().createdAt.toISOString());
  for (const changes of [{ userId: other }, { studentId: "64-99999" }]) {
    await assert.rejects(f.service.getOwnWallet(actor, { ...parsed, cursor: { ...parsed.cursor!, ...changes } }), WalletCursorError);
  }
});

test("wallet HTTP rejects owner selectors and malformed input and sends private responses", async () => {
  const handler = fixture().handler();
  const response = await handler(new Request("http://localhost/api/wallet/me"));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("vary"), "Cookie");
  for (const suffix of ["?userId=" + other, "?studentId=64-99999", "?limit=0", "?limit=51", "?limit=1.5",
    "?limit=2&limit=3", "?cursor=invalid", "?category=financial", "?cursor=" + Buffer.from("{}").toString("base64url")]) {
    assert.equal((await handler(new Request("http://localhost/api/wallet/me" + suffix))).status, 400, suffix);
  }
  assert.equal((await fixture().handler(null)(new Request("http://localhost/api/wallet/me"))).status, 401);
});

test("wallet failures return errors, never zero balances or private diagnostics", async t => {
  t.mock.method(console, "error", () => {});
  for (const error of [new DatabaseConfigurationError(), new DatabaseConnectionError("SECRET_URI"), new WalletDataError(), new Error("SECRET_RECORD")]) {
    const handler = createWalletHandler(async () => { throw error; }, fixture().service);
    const response = await handler(new Request("http://localhost/api/wallet/me"));
    assert.equal(response.status, error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError || error instanceof WalletDataError ? 503 : 500);
    const text = await response.text();
    assert.equal(text.includes("SECRET"), false);
    assert.equal(text.includes('"balance"'), false);
  }
});

test("money stays in EGP and only binary representation noise is normalized", () => {
  for (const value of [0, 0.01, 1.23, 3600, 5000.5, 20000000000000.13]) assert.equal(normalizeWalletAmount(value), value);
  assert.equal(normalizeWalletAmount(0.1 + 0.2), 0.3);
  for (const value of ["5000", null, -1, NaN, Infinity, 1.234, 20000000000000.125]) assert.equal(normalizeWalletAmount(value), null);
  assert.match(formatWalletAmount(0), /EGP\s*0\.00/);
});

test("wallet rendering preserves signs, references and explicit unavailable states", async () => {
  const f = fixture();
  f.setRecords([row({ recordType: "refund", resultingWalletBalance: null, referenceNumber: "<script>ref</script>" }), row()]);
  const data = await f.service.getOwnWallet(actor, { limit: 20 });
  const history = renderToStaticMarkup(createElement(WalletHistory, { items: data.history.items }));
  for (const text of ["Refund credit", "Payment debit", "Money in", "Money out", "Not recorded", "&lt;script&gt;", "Balance after transaction"]) assert.ok(history.includes(text), text);
  assert.equal(history.includes("<script>"), false);
  const summary = renderToStaticMarkup(createElement(WalletSummary, { balance: { state: "unavailable" } }));
  assert.ok(summary.includes("Not recorded"));
  assert.equal(summary.includes("0.00"), false);
});
