import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { USER_ROLES } from "@/constants";
import ApprovedExtraHoursCard from "@/components/extra-hours/approvedExtraHoursCard";
import { createStudentExtraHoursHandler } from "@/lib/studentExtraHoursApi";
import { StudentExtraHoursService, StudentExtraHoursAccessError, StudentExtraHoursAuthenticationError,
  StudentExtraHoursCursorError, StudentExtraHoursDataError } from "@/services/studentExtraHours.service";
import type { ApprovedExtraHours, ExtraHoursActor, StudentExtraHoursRepositoryPort } from "@/types/studentExtraHours.types";
import { approvedExtraHoursSchema, studentExtraHoursQuerySchema } from "@/validators/studentExtraHours.validator";
import { navigationForRole } from "@/utils/navigation.utils";

const actor: ExtraHoursActor = { userId: "000000000000000000000001", role: "advisingStudent", accountStatus: "active" };
const row: ApprovedExtraHours = { id: "000000000000000000000101", academicYear: "2026/2027", season: "Winter",
  requestedHours: 4, courses: [
    { code: "MATH 301", creditHours: 2, isRepeat: true, pricePerHour: 1000, subtotal: 2000 },
    { code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600 },
  ], totalCost: 3600, coordinatorNote: "Approved for this term", resolvedAt: "2026-11-09T10:00:00.000Z",
  submittedAt: "2026-11-08T10:00:00.000Z", settlementOption: null, settlementStatus: "awaitingPaymentChoice", paymentChoice: null, paymentChoiceVersion: 0 };
function fixture(rows: unknown[] = [row], overrides: Partial<StudentExtraHoursRepositoryPort> = {}) {
  const calls: string[] = [];
  const repository: StudentExtraHoursRepositoryPort = {
    async account(id) { return { id, role: "advisingStudent", accountStatus: "active", studentId: "64-12345" }; },
    async approved(studentId) { calls.push(studentId); return rows; }, ...overrides,
  };
  return { service: new StudentExtraHoursService(repository), calls };
}
test("approved requests expose exact itemized prices and resolve owner from the account", async () => {
  const { service, calls } = fixture();
  assert.deepEqual(await service.list(actor, { limit: 10 }), { items: [row], nextCursor: null });
  assert.deepEqual(calls, ["64-12345"]);
});
test("only an active Advising Student can read this endpoint", async () => {
  for (const role of USER_ROLES.filter(role => role !== "advisingStudent")) {
    await assert.rejects(fixture().service.list({ ...actor, role }, { limit: 10 }), StudentExtraHoursAccessError);
  }
  await assert.rejects(fixture().service.list(null, { limit: 10 }), StudentExtraHoursAuthenticationError);
  await assert.rejects(fixture().service.list({ ...actor, accountStatus: "inactive" }, { limit: 10 }), StudentExtraHoursAuthenticationError);
});
test("account deletion, deactivation, role changes and missing IDs are rechecked", async () => {
  for (const account of [null, { id: actor.userId, role: "advisingStudent" as const, accountStatus: "inactive" as const }]) {
    await assert.rejects(fixture([], { async account() { return account; } }).service.list(actor, { limit: 10 }), StudentExtraHoursAuthenticationError);
  }
  await assert.rejects(fixture([], { async account(id) { return { id, role: "normalStudent", accountStatus: "active" }; } }).service.list(actor, { limit: 10 }), StudentExtraHoursAccessError);
  await assert.rejects(fixture([], { async account(id) { return { id, role: "advisingStudent", accountStatus: "active" }; } }).service.list(actor, { limit: 10 }), StudentExtraHoursDataError);
});
test("continuation cursors preserve tied-date IDs and cannot switch owner", async () => {
  const { service } = fixture([row, { ...row, id: "000000000000000000000100" }]);
  const page = await service.list(actor, { limit: 1 });
  assert.equal(page.items.length, 1);
  const query = studentExtraHoursQuerySchema.parse({ limit: "1", cursor: page.nextCursor });
  assert.equal(query.cursor?.submittedAt, row.submittedAt);
  assert.equal(query.cursor?.id, row.id);
  for (const cursor of [{ ...query.cursor!, userId: "000000000000000000000002" }, { ...query.cursor!, studentId: "64-99999" }]) {
    await assert.rejects(service.list(actor, { ...query, cursor }), StudentExtraHoursCursorError);
  }
});
test("invalid price arithmetic, duplicate courses and malformed financial fields fail safely", async () => {
  const invalid = [ { ...row, totalCost: 1 }, { ...row, requestedHours: 5 }, { ...row, settlementStatus: null },
    { ...row, courses: [row.courses[0], row.courses[0]] },
    { ...row, courses: [{ ...row.courses[0], subtotal: 2000.001 }, row.courses[1]] },
    { ...row, courses: [{ ...row.courses[0], creditHours: -2 }, row.courses[1]] },
    { ...row, totalCost: Infinity }, { ...row, submittedAt: "bad date" } ];
  for (const record of invalid) await assert.rejects(fixture([record]).service.list(actor, { limit: 10 }), StudentExtraHoursDataError);
  assert.equal(approvedExtraHoursSchema.safeParse({ ...row, resolvedAt: null, coordinatorNote: null }).success, true);
});
test("query validation rejects identity selection, unknown values and invalid cursors", () => {
  for (const query of [{ studentId: "64-12345" }, { userId: actor.userId }, { limit: "0" }, { limit: "51" }, { cursor: "bad" }, { status: "pending" }]) {
    assert.equal(studentExtraHoursQuerySchema.safeParse(query).success, false);
  }
});
test("HTTP responses are private and validate queries after authentication", async () => {
  const handler = createStudentExtraHoursHandler(async () => actor, fixture().service);
  const good = await handler(new Request("https://example.test/api/extra-hours/me"));
  assert.equal(good.status, 200);
  assert.equal(good.headers.get("cache-control"), "private, no-store");
  assert.equal(good.headers.get("vary"), "Cookie");
  for (const suffix of ["?studentId=64-99999", "?limit=1&limit=2", "?cursor=bad"]) {
    assert.equal((await handler(new Request("https://example.test/api/extra-hours/me" + suffix))).status, 400);
  }
  const signedOut = createStudentExtraHoursHandler(async () => null, fixture().service);
  assert.equal((await signedOut(new Request("https://example.test/api/extra-hours/me?unknown=true"))).status, 401);
});
test("corrupt stored data maps to a safe 503 and empty results are valid", async () => {
  const handler = createStudentExtraHoursHandler(async () => actor, fixture([{ ...row, totalCost: -1 }]).service);
  assert.equal((await handler(new Request("https://example.test/api/extra-hours/me"))).status, 503);
  assert.deepEqual(await fixture([]).service.list(actor, { limit: 10 }), { items: [], nextCursor: null });
});
test("rendered card includes rates, hours, totals and safely escaped Coordinator text", () => {
  const html = renderToStaticMarkup(createElement(ApprovedExtraHoursCard, { request: { ...row, coordinatorNote: "<script>bad</script>" } }));
  for (const text of ["MATH 301", "CSEN 901", "Price per hour", "Subtotal", "Credit hours", "3,600.00", "Awaiting payment choice"]) assert.ok(html.includes(text));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});
test("extra-hours navigation is limited to Advising Students", () => {
  for (const role of USER_ROLES) {
    assert.equal(navigationForRole(role, "/profile").links.some(link => link.href === "/student/extra-hours"), role === "advisingStudent");
  }
});
