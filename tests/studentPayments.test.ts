import test from "node:test";
import assert from "node:assert/strict";
import { StudentPaymentsService, StudentPaymentsError } from "@/services/studentPayments.service";
import { createStudentPaymentsHandler } from "@/lib/studentPaymentsApi";
import { studentPaymentsQuerySchema } from "@/validators/studentPayments.validator";
import { PROTECTED_PATH_ROLES, USER_ROLES } from "@/constants";
import type { StudentPaymentsActor, StudentPaymentsRepositoryPort } from "@/types/studentPayments.types";
const actor: StudentPaymentsActor = { userId: "000000000000000000000001", role: "advisingStudent", accountStatus: "active" };
const row = { id: "000000000000000000000201", requestId: "000000000000000000000101", studentId: "64-12345", linkedStudentId: "64-12345",
  recordType: "payment", status: "paid", method: "wallet", amount: 3200, currency: "EGP", reference: "EH-W-example",
  installment: null, createdAt: "2026-11-10T10:00:00.000Z", confirmedAt: null, reversedAt: null, reversalReason: null };
function fixture() {
  const state = { account: { id: actor.userId, role: "advisingStudent", accountStatus: "active", studentId: "64-12345" } as
    { id: string; role: string; accountStatus: string; studentId?: string } | null, rows: [structuredClone(row)] as unknown[], calls: [] as string[] };
  const repo: StudentPaymentsRepositoryPort = { async account() { return state.account; }, async records(studentId) { state.calls.push(studentId); return state.rows; } };
  return { state, service: new StudentPaymentsService(repo) };
}
const rejects = (code: StudentPaymentsError["code"]) => (error: unknown) => error instanceof StudentPaymentsError && error.code === code;
test("own history exposes each settlement method/status without ownership evidence or balance mutation", async () => {
  const f = fixture();
  for (const patch of [{}, { method: "gateway", status: "failed" }, { method: "gateway", status: "cancelled" },
    { method: "installment", status: "deferred", recordType: "deferredCharge", installment: "December installment", confirmedAt: row.createdAt },
    { method: "wallet", status: "refunded", recordType: "payment", reversedAt: row.createdAt, reversalReason: "Approved refund" },
    { method: "wallet", status: "paid", recordType: "refund", reversedAt: row.createdAt, reversalReason: "Approved refund" }]) {
    f.state.rows = [{ ...row, ...patch }]; const before = structuredClone(f.state.rows);
    const result = await f.service.list(actor, { limit: 10 });
    assert.equal(result.items[0].method, patch.method ?? "wallet"); assert.equal(result.items[0].status, patch.status ?? "paid");
    assert.ok(!JSON.stringify(result).includes("linkedStudentId")); assert.ok(!JSON.stringify(result).includes("walletBalance"));
    assert.deepEqual(f.state.rows, before);
  }
  assert.ok(f.state.calls.every(id => id === "64-12345"));
});
test("payment history rechecks active owner account and rejects every other role", async () => {
  const f = fixture(); await assert.rejects(f.service.list(null, { limit: 10 }), rejects("authentication"));
  for (const role of USER_ROLES.filter(role => role !== "advisingStudent")) await assert.rejects(f.service.list({ ...actor, role }, { limit: 10 }), rejects("access"));
  await assert.rejects(f.service.list({ ...actor, accountStatus: "inactive" }, { limit: 10 }), rejects("authentication"));
  f.state.account!.accountStatus = "inactive"; await assert.rejects(f.service.list(actor, { limit: 10 }), rejects("authentication"));
  f.state.account = null; await assert.rejects(f.service.list(actor, { limit: 10 }), rejects("authentication"));
  const changed = fixture(); changed.state.account!.role = "normalStudent"; await assert.rejects(changed.service.list(actor, { limit: 10 }), rejects("access"));
  const missing = fixture(); delete missing.state.account!.studentId; await assert.rejects(missing.service.list(actor, { limit: 10 }), rejects("unavailable"));
});
test("missing/foreign linked requests and corrupt money/dates/references fail without disclosure", async () => {
  for (const patch of [{ linkedStudentId: null }, { linkedStudentId: "64-99999" }, { studentId: "64-99999" },
    { amount: 1.001 }, { amount: -1 }, { currency: "USD" }, { status: "invented" }, { createdAt: "bad" }, { reference: "" }]) {
    const f = fixture(); f.state.rows = [{ ...row, ...patch }];
    await assert.rejects(f.service.list(actor, { limit: 10 }), rejects("unavailable"));
  }
});
test("payment cursors bind account/student/method/status and cannot continue under changed filters", async () => {
  const f = fixture(); f.state.rows = [row, { ...row, id: actor.userId }];
  const result = await f.service.list(actor, { limit: 1 }); assert.ok(result.nextCursor);
  const query = studentPaymentsQuerySchema.parse({ limit: "1", cursor: result.nextCursor });
  assert.equal((await f.service.list(actor, query)).items.length, 1);
  for (const change of [{ method: "gateway" as const }, { status: "failed" as const }]) await assert.rejects(f.service.list(actor, { ...query, ...change }), rejects("input"));
  await assert.rejects(f.service.list(actor, { ...query, cursor: { ...query.cursor!, userId: row.id } }), rejects("input"));
  await assert.rejects(f.service.list(actor, { ...query, cursor: { ...query.cursor!, studentId: "64-99999" } }), rejects("input"));
  f.state.rows = []; assert.deepEqual(await f.service.list(actor, { limit: 10 }), { items: [], nextCursor: null });
});
test("method/status constraints and strict HTTP queries preserve private response contract", async () => {
  const f = fixture(); await assert.rejects(f.service.list(actor, { limit: 10, method: "gateway" }), rejects("unavailable"));
  await assert.rejects(f.service.list(actor, { limit: 10, status: "failed" }), rejects("unavailable"));
  const handler = createStudentPaymentsHandler(async () => actor, f.service), base = "http://localhost/api/extra-hours/payments/me";
  for (const query of ["?studentId=64-99999", "?userId=other", "?limit=0", "?limit=51", "?limit=10&limit=20", "?method=cash", "?status=pending", "?cursor=%%%"])
    assert.equal((await handler(new Request(base + query))).status, 400);
  const response = await handler(new Request(base)); assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store"); assert.equal(response.headers.get("Vary"), "Cookie");
  assert.equal((await response.json()).data.items[0].amount, 3200);
  assert.equal((await createStudentPaymentsHandler(async () => null, f.service)(new Request(base))).status, 401);
});
test("payment page has an explicit Advising Student guard before the generic student prefix", () => {
  const match = PROTECTED_PATH_ROLES.find(rule => "/student/payments".startsWith(rule.prefix));
  assert.deepEqual(match?.roles, ["advisingStudent"]);
});
