import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { USER_ROLES } from "@/constants";
import ExtraHoursPaymentChoiceForm from "@/components/extra-hours/extraHoursPaymentChoice";
import { createExtraHoursChoiceHandler } from "@/lib/extraHoursChoiceApi";
import { ExtraHoursChoiceConflictError, ExtraHoursChoiceNotFoundError, ExtraHoursChoiceService } from "@/services/extraHoursChoice.service";
import { StudentExtraHoursAccessError, StudentExtraHoursAuthenticationError, StudentExtraHoursDataError } from "@/services/studentExtraHours.service";
import type { ApprovedExtraHours, ExtraHoursActor, StudentExtraHoursChoiceRepositoryPort } from "@/types/studentExtraHours.types";
import { extraHoursChoiceSchema } from "@/validators/studentExtraHours.validator";

const actor: ExtraHoursActor = { userId: "000000000000000000000001", role: "advisingStudent", accountStatus: "active" };
const row: ApprovedExtraHours = { id: "000000000000000000000101", academicYear: "2026/2027", season: "Winter",
  requestedHours: 2, courses: [{ code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600 }],
  totalCost: 1600, coordinatorNote: null, resolvedAt: null, submittedAt: "2026-11-08T10:00:00.000Z",
  settlementOption: null, settlementStatus: "awaitingPaymentChoice", paymentChoice: null, paymentChoiceVersion: 0 };
function fixture(overrides: Partial<StudentExtraHoursChoiceRepositoryPort> = {}) {
  const writes: Parameters<StudentExtraHoursChoiceRepositoryPort["saveChoice"]>[0][] = [];
  const repository: StudentExtraHoursChoiceRepositoryPort = {
    async account(id) { return { id, role: "advisingStudent", accountStatus: "active", studentId: "64-12345" }; },
    async choiceRequest(studentId, id) {
      assert.equal(studentId, "64-12345"); assert.equal(id, row.id);
      return { details: row, coordinatorDecision: "approved", financialRecordId: null, reversedAt: null, settlementOption: null };
    },
    async saveChoice(input) { writes.push(input); return true; }, ...overrides,
  };
  return { repository, writes, service: new ExtraHoursChoiceService(repository) };
}
const input = { choice: "payNow" as const, expectedVersion: 0 };
test("both payment intentions persist a version without creating a settlement", async () => {
  for (const choice of ["payNow", "nextInstallment"] as const) {
    const { service, writes } = fixture();
    const result = await service.choose(actor, row.id, { ...input, choice });
    assert.deepEqual(result, { choice, version: 1, settlementStatus: "awaitingPaymentChoice" });
    assert.equal(writes.length, 1);
    assert.equal(writes[0].studentId, "64-12345");
    assert.equal(writes[0].choice, choice);
    assert.ok(writes[0].now instanceof Date);
    assert.equal("settlementOption" in writes[0], false);
  }
});
test("other roles and inactive/replaced accounts cannot choose", async () => {
  for (const role of USER_ROLES.filter(role => role !== "advisingStudent")) await assert.rejects(fixture().service.choose({ ...actor, role }, row.id, input), StudentExtraHoursAccessError);
  await assert.rejects(fixture().service.choose(null, row.id, input), StudentExtraHoursAuthenticationError);
  await assert.rejects(fixture({ async account() { return null; } }).service.choose(actor, row.id, input), StudentExtraHoursAuthenticationError);
  await assert.rejects(fixture({ async account(id) { return { id, role: "normalStudent", accountStatus: "active" }; } }).service.choose(actor, row.id, input), StudentExtraHoursAccessError);
});
test("foreign and absent requests share a not-found response", async () => {
  await assert.rejects(fixture({ async choiceRequest() { return null; } }).service.choose(actor, row.id, input), ExtraHoursChoiceNotFoundError);
});
test("pending/rejected requests, settled requests and financial/reversal links are immutable", async () => {
  const base = (await fixture().repository.choiceRequest("64-12345", row.id))!;
  for (const change of [{ coordinatorDecision: "pending" }, { coordinatorDecision: "rejected" },
    { financialRecordId: row.id }, { reversedAt: new Date() }, { settlementOption: "wallet" },
    ...["paid", "deferredToNextInstallment", "failed", "cancelled", "refunded"].map(settlementStatus => ({ details: { ...row, settlementStatus } }))]) {
    const { service, writes } = fixture({ async choiceRequest() { return { ...base, ...change }; } });
    await assert.rejects(service.choose(actor, row.id, input), ExtraHoursChoiceConflictError);
    assert.equal(writes.length, 0);
  }
});
test("stale versions and concurrent state changes do not silently overwrite", async () => {
  await assert.rejects(fixture().service.choose(actor, row.id, { ...input, expectedVersion: 1 }), ExtraHoursChoiceConflictError);
  await assert.rejects(fixture({ async saveChoice() { return false; } }).service.choose(actor, row.id, input), ExtraHoursChoiceConflictError);
});
test("invalid approval arithmetic prevents any choice write", async () => {
  const base = (await fixture().repository.choiceRequest("64-12345", row.id))!;
  const { service, writes } = fixture({ async choiceRequest() { return { ...base, details: { ...row, totalCost: 1 } }; } });
  await assert.rejects(service.choose(actor, row.id, input), StudentExtraHoursDataError);
  assert.equal(writes.length, 0);
});
test("input cannot specify amounts, identities, settlement status or payment method", () => {
  for (const body of [{ ...input, studentId: "64-99999" }, { ...input, amount: 1 }, { ...input, settlementStatus: "paid" },
    { ...input, choice: "wallet" }, { ...input, expectedVersion: -1 }, { choice: "payNow" }]) assert.equal(extraHoursChoiceSchema.safeParse(body).success, false);
});
test("mutation enforces session, origin, strict JSON/params/query and private responses", async () => {
  const handler = createExtraHoursChoiceHandler(async () => actor, fixture().service);
  const context = { params: Promise.resolve({ id: row.id }) };
  function request(body = JSON.stringify(input), origin: string | null = "https://example.test", query = "") {
    return new Request("https://example.test/api/extra-hours/" + row.id + "/choice" + query, { method: "PATCH",
      headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body });
  }
  const response = await handler(request(), context);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("vary"), "Cookie");
  for (const origin of [null, "null", "https://attacker.test"]) assert.equal((await handler(request(undefined, origin), context)).status, 403);
  assert.equal((await handler(request("{"), context)).status, 400);
  assert.equal((await handler(request(JSON.stringify({ ...input, amount: 1 })), context)).status, 400);
  assert.equal((await handler(request(undefined, undefined, "?userId=other"), context)).status, 400);
  assert.equal((await handler(request(), { params: Promise.resolve({ id: "invalid" }) })).status, 400);
  const missing = createExtraHoursChoiceHandler(async () => null, fixture().service);
  assert.equal((await missing(request(), context)).status, 401);
});
test("choice controls render only before settlement and explain that no charge is confirmed", () => {
  const render = (request: ApprovedExtraHours) => renderToStaticMarkup(createElement(ExtraHoursPaymentChoiceForm, { request }));
  const html = render(row);
  assert.ok(html.includes("Pay now")); assert.ok(html.includes("Next university installment"));
  assert.ok(html.includes('type="radio"')); assert.ok(html.includes("Save payment choice"));
  assert.equal(render({ ...row, settlementStatus: "paid" }), "");
  assert.ok(render({ ...row, paymentChoice: "nextInstallment" }).includes("No charge confirmed"));
});
