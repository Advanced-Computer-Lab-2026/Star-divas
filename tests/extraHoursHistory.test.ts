import test from "node:test";
import assert from "node:assert/strict";
import { ExtraHoursHistoryService, ExtraHoursHistoryError } from "@/services/extraHoursHistory.service";
import { createExtraHoursHistoryHandler } from "@/lib/extraHoursHistoryApi";
import { extraHoursHistoryQuerySchema, extraHoursHistoryRecordsQuerySchema } from "@/validators/extraHoursHistory.validator";
import { EXTRA_HOURS_SETTLEMENT_LABELS } from "@/constants/extraHoursHistory";
import { navigationForRole } from "@/utils/navigation.utils";
import type { ExtraHoursHistoryRepositoryPort, HistoryAccount, HistoryActor, HistoryRecord, HistoryRequest } from "@/types/extraHoursHistory.types";
const userId = "000000000000000000000001", id = "000000000000000000000101";
const actor: HistoryActor = { userId, role: "advisingStudent", accountStatus: "active" };
const request: HistoryRequest = { id, studentId: "64-12345", academicYear: "2026/2027", season: "Winter", requestedHours: 2,
  courses: [{ code: "CSEN 901", creditHours: 2 }], coordinatorDecision: "approved", coordinatorNote: "Coordinator decision note",
  submittedAt: "2026-11-08T10:00:00.000Z", resolvedAt: "2026-11-09T10:00:00.000Z", settlementStatus: "paid", settlementOption: "wallet",
  reversedAt: null, reversalReason: null, paymentReconciliationRequired: false };
const record: HistoryRecord = { id: "000000000000000000000201", requestId: id, studentId: request.studentId, createdAt: "2026-11-09T12:00:00.000Z",
  recordType: "payment", status: "paid", method: "wallet", amount: 1600, currency: "EGP", reference: "EH-W-" + id,
  installment: null, confirmedAt: null, reversedAt: null, reversalReason: null };
function fixture() {
  const state = { account: { id: userId, role: actor.role, accountStatus: "active", studentId: request.studentId, inAdvisingSystem: true } as HistoryAccount | null,
    targetRole: "advisingStudent", assignedAdvisorId: userId, requests: [structuredClone(request)] as unknown[], records: [structuredClone(record)] as unknown[], scopes: [] as (string | undefined)[] };
  const repo: ExtraHoursHistoryRepositoryPort = { async account() { return state.account; }, async student() { return { role: state.targetRole, assignedAdvisorId: state.assignedAdvisorId }; },
    async list(studentId) { state.scopes.push(studentId); return state.requests; },
    async request(studentId, id) { state.scopes.push(studentId); return studentId && studentId !== request.studentId ? null : state.requests.find(row => (row as HistoryRequest).id === id) ?? null; },
    async timeline() { return []; },
    async records(studentId) { state.scopes.push(studentId); return state.records; } };
  return { state, service: new ExtraHoursHistoryService(repo) };
}
const rejects = (code: ExtraHoursHistoryError["code"]) => (error: unknown) => error instanceof ExtraHoursHistoryError && error.code === code;
test("student history uses stored owner scope, returns recorded decision and every settlement status", async () => {
  const f = fixture();
  for (const settlementStatus of Object.keys(EXTRA_HOURS_SETTLEMENT_LABELS)) {
    f.state.requests = [{ ...request, settlementStatus }];
    const page = await f.service.list(actor, { limit: 10 });
    assert.equal(page.items[0].settlementStatus, settlementStatus); assert.equal(page.items[0].coordinatorNote, request.coordinatorNote);
  }
  assert.ok(f.state.scopes.every(scope => scope === request.studentId));
  await assert.rejects(f.service.list(actor, { limit: 10, studentId: request.studentId }), rejects("access"));
});
test("pending/rejected/withdrawn requests retain decisions and missing settlement/date values", async () => {
  const f = fixture();
  for (const coordinatorDecision of ["pending", "rejected", "withdrawn"]) {
    f.state.requests = [{ ...request, coordinatorDecision, resolvedAt: null, settlementStatus: null, settlementOption: null }];
    const page = await f.service.list(actor, { limit: 10 });
    assert.equal(page.items[0].coordinatorDecision, coordinatorDecision); assert.equal(page.items[0].settlementStatus, null);
    assert.equal(page.items[0].resolvedAt, null);
  }
});
test("history denies inactive/deleted/changed roles, administrators, normal students and removed advisors", async () => {
  const f = fixture(); await assert.rejects(f.service.list(null, { limit: 10 }), rejects("authentication"));
  for (const role of ["normalStudent", "administrator"] as const) await assert.rejects(f.service.list({ ...actor, role }, { limit: 10 }), rejects("access"));
  f.state.account = null; await assert.rejects(f.service.list(actor, { limit: 10 }), rejects("authentication"));
  const changed = fixture(); changed.state.account!.role = "coordinator";
  await assert.rejects(changed.service.list(actor, { limit: 10 }), rejects("access"));
  const removed = fixture(); removed.state.account!.role = "advisor"; removed.state.account!.inAdvisingSystem = false;
  await assert.rejects(removed.service.list({ ...actor, role: "advisor" }, { limit: 10, studentId: request.studentId }), rejects("access"));
});
test("advisors and coordinators can read advising students, but must supply an existing advising target", async () => {
  for (const role of ["advisor", "coordinator"] as const) {
    const f = fixture(); f.state.account!.role = role;
    const staff = { ...actor, role };
    await assert.rejects(f.service.list(staff, { limit: 10 }), rejects("input"));
    assert.equal((await f.service.list(staff, { limit: 10, studentId: request.studentId })).items.length, 1);
    assert.equal((await f.service.detail(staff, id, { limit: 10 })).records.length, 1);
    f.state.targetRole = "normalStudent";
    await assert.rejects(f.service.list(staff, { limit: 10, studentId: request.studentId }), rejects("notFound"));
    await assert.rejects(f.service.detail(staff, id, { limit: 10 }), rejects("notFound"));
  }
});
test("detail retains failed/success/reversal evidence and rejects foreign record contamination", async () => {
  const f = fixture();
  f.state.records = [{ ...record, status: "failed", reference: "PM-FAIL-1" }, record,
    { ...record, recordType: "refund", status: "refunded", reference: "REF-1", reversalReason: "Withdrawn", reversedAt: record.createdAt }];
  const before = structuredClone(f.state.records);
  assert.equal((await f.service.detail(actor, id, { limit: 10 })).records.length, 3);
  assert.deepEqual(f.state.records, before);
  f.state.records = [{ ...record, studentId: "64-99999" }];
  await assert.rejects(f.service.detail(actor, id, { limit: 10 }), rejects("unavailable"));
  f.state.records = [{ ...record, requestId: userId }];
  await assert.rejects(f.service.detail(actor, id, { limit: 10 }), rejects("unavailable"));
});
test("bounded list/outcome cursors bind owner, target, filter and request", async () => {
  const f = fixture(); f.state.requests = [request, { ...request, id: userId }];
  const page = await f.service.list(actor, { limit: 1 }); assert.ok(page.nextCursor);
  const query = extraHoursHistoryQuerySchema.parse({ limit: "1", cursor: page.nextCursor });
  await f.service.list(actor, query);
  await assert.rejects(f.service.list(actor, { ...query, decision: "approved" }), rejects("input"));
  f.state.records = [record, record];
  const detail = await f.service.detail(actor, id, { limit: 1 }); assert.ok(detail.nextCursor);
  const recordQuery = extraHoursHistoryRecordsQuerySchema.parse({ limit: "1", cursor: detail.nextCursor });
  await f.service.detail(actor, id, recordQuery);
  await assert.rejects(f.service.detail(actor, userId, recordQuery), rejects("input"));
  await assert.rejects(f.service.list(actor, extraHoursHistoryQuerySchema.parse({ cursor: detail.nextCursor })), rejects("input"));
});
test("invalid persisted request/financial values fail safely, empty histories remain valid", async () => {
  const f = fixture(); f.state.requests = [{ ...request, coordinatorDecision: "invented" }];
  await assert.rejects(f.service.list(actor, { limit: 10 }), rejects("unavailable"));
  f.state.requests = [request]; f.state.records = [{ ...record, amount: 1600.001 }];
  await assert.rejects(f.service.detail(actor, id, { limit: 10 }), rejects("unavailable"));
  f.state.records = []; assert.deepEqual((await f.service.detail(actor, id, { limit: 10 })).records, []);
  f.state.requests = []; assert.deepEqual(await f.service.list(actor, { limit: 10 }), { items: [], nextCursor: null });
});
test("history HTTP validates strict queries, signed actor, private responses and request IDs", async () => {
  const f = fixture(), handler = createExtraHoursHistoryHandler(async () => actor, f.service);
  const base = "http://localhost/api/extra-hours/history";
  for (const query of ["?limit=0", "?limit=51", "?limit=1&limit=2", "?decision=other", "?cursor=%%%", "?owner=1"]) {
    assert.equal((await handler(new Request(base + query))).status, 400);
  }
  const response = await handler(new Request(base)); assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store"); assert.equal(response.headers.get("Vary"), "Cookie");
  assert.equal((await response.json()).data.items[0].coordinatorDecision, "approved");
  const anonymous = createExtraHoursHistoryHandler(async () => null, f.service);
  assert.equal((await anonymous(new Request(base))).status, 401);
  const detail = createExtraHoursHistoryHandler(async () => actor, f.service, true);
  assert.equal((await detail(new Request(base), { params: Promise.resolve({ id: "invalid" }) })).status, 400);
  assert.equal((await detail(new Request(base + "?studentId=64-12345"), { params: Promise.resolve({ id }) })).status, 400);
});
test("staff navigation exposes history only to requirement-95 staff roles", () => {
  for (const role of ["advisor", "coordinator"] as const) assert.ok(navigationForRole(role, "/").links.some(link => link.href === "/advising/extra-hours/history"));
  for (const role of ["normalStudent", "administrator"] as const) assert.ok(!navigationForRole(role, "/").links.some(link => link.href.includes("extra-hours/history")));
});

test("history rechecks assignment on list, detail and subsequent pages", async () => {
  const f = fixture(); f.state.account!.role = "advisor";
  const advisor = { ...actor, role: "advisor" as const };
  assert.equal((await f.service.detail(advisor, id, { limit: 10 })).request.id, id);
  f.state.assignedAdvisorId = "000000000000000000000999";
  await assert.rejects(f.service.list(advisor, { limit: 10, studentId: request.studentId }), rejects("notFound"));
  await assert.rejects(f.service.detail(advisor, id, { limit: 10 }), rejects("notFound"));
  f.state.account!.role = "coordinator";
  assert.equal((await f.service.detail({ ...actor, role: "coordinator" }, id, { limit: 10 })).request.id, id);
});
