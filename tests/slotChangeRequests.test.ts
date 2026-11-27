import assert from "node:assert/strict";
import test from "node:test";
import { SlotChangeService } from "../src/services/slotChange.service";
import { createSlotChangeHandlers } from "../src/lib/slotChangeApi";
import { slotChangeQuerySchema, submitSlotChangeSchema } from "../src/validators/scheduleRequest.validator";
import { requestFixture } from "./support/scheduleRequestStore";

function fixture() {
  const fixture = requestFixture();
  const { store, actor } = fixture;
  store.people[0].role = "advisingStudent";
  store.people[1].role = "advisor"; store.people[1].inAdvisingSystem = true;
  store.people[2].role = "coordinator";
  store.people[0].assignedAdvisorId = store.people[1].id;
  store.schedules[0].studentType = "advisingStudent"; store.schedules[0].status = "readyForStudentReview";
  store.offered[0].slots[1].assignedCount = 0; store.offered[0].slots[1].remainingCapacity = 1;
  const service = new SlotChangeService(store, () => fixture.now);
  const submit = () => service.submit(actor(0), { term: fixture.term.id, courseCode: "CSEN 901", currentSlotId: "L1", preferenceNote: "Prefer group 2" });
  return { ...fixture, service, submit };
}
test("40: review-only submission binds current course/meeting/advisor and never changes assignments or seats", async () => {
  const { store, service, submit, actor, term } = fixture();
  const seats = structuredClone(store.offered), slots = structuredClone(store.schedules[0].assignedSlots);
  const row = await submit();
  assert.equal(row.advisorId, store.people[1].id); assert.equal(row.componentType, "lecture");
  assert.deepEqual(store.offered, seats); assert.deepEqual(store.schedules[0].assignedSlots, slots);
  await assert.rejects(submit(), /pending request/);
  store.schedules[0].status = "processed";
  await assert.rejects(service.submit(actor(0), { term: term.id, courseCode: "CSEN 901", currentSlotId: "L2", preferenceNote: "" }), /required state/);
  assert.equal(submitSlotChangeSchema.safeParse({ term: term.id, courseCode: "CSEN 901", currentSlotId: "L1", studentId: "99-90002" }).success, false);
});

test("40/48: a selected course without meetings blocks submission and approval even with a stale valid flag", async () => {
  const { store, service, submit, actor } = fixture();
  store.schedules[0].selectedCourses = ["CSEN 901", { courseCode: "CSEN 902", inclusion: "mandatory" }];
  const beforeSubmission = structuredClone(store.schedules);
  await assert.rejects(submit(), /selected course.*meeting/i);
  assert.deepEqual(store.schedules, beforeSubmission);
  assert.equal(store.slotRows.length, 0);

  store.schedules[0].selectedCourses = ["CSEN 901"];
  const row = await submit();
  store.schedules[0].selectedCourses.push({ courseCode: "CSEN 902", inclusion: "mandatory" });
  const schedules = structuredClone(store.schedules), seats = structuredClone(store.offered);
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "" }), /selected course.*meeting/i);
  assert.deepEqual(store.schedules, schedules);
  assert.deepEqual(store.offered, seats);
  assert.equal(store.slotRows[0].status, "pending");
});
test("41/42: students see own requests/responses, withdraw only pending, and cannot decide requests", async () => {
  const { store, service, submit, actor } = fixture(); const row = await submit();
  assert.equal((await service.list(actor(0), { page: 1 })).items.length, 1);
  await assert.rejects(service.act(actor(0), row.id, { action: "reject", responseNote: "" }), /Only an assigned/);
  await service.act(actor(0), row.id, { action: "withdraw" });
  assert.equal(store.slotRows[0].status, "withdrawn");
  await assert.rejects(service.act(actor(0), row.id, { action: "withdraw" }), /pending/);
});
test("43–46: staff list/detail scopes follow current advisor assignment; coordinator can access all", async () => {
  const { store, service, submit, actor } = fixture(); const row = await submit();
  assert.equal((await service.list(actor(1), { page: 1 })).items.length, 1);
  store.people[0].assignedAdvisorId = null;
  assert.equal((await service.list(actor(1), { page: 1 })).items.length, 0);
  await assert.rejects(service.detail(actor(1), row.id), /not found/);
  assert.equal((await service.list(actor(2), { page: 1 })).items.length, 1);
  assert.equal((await service.detail(actor(2), row.id)).request.preferenceNote, "Prefer group 2");
  assert.equal(slotChangeQuerySchema.safeParse({ page: 1, startDate: "2026-02-30" }).success, false);
  assert.equal(slotChangeQuerySchema.safeParse({ startDate: "2026-11-06", endDate: "2026-11-05" }).success, false);
});
test("47/48: comparison shows remaining seats/clashes; approval moves both capacities and keeps review state plus extra-hour attribution", async () => {
  const { store, service, submit, actor } = fixture();
  store.schedules[0].assignedSlots[0].extraHoursRequestId = "670000000000000000000099";
  const row = await submit();
  const detail = await service.detail(actor(1), row.id);
  assert.equal(detail.alternatives[0].remainingCapacity, 1); assert.deepEqual(detail.alternatives[0].clashes, []);
  await service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "Group 2 approved" });
  assert.equal(store.schedules[0].assignedSlots[0].slotId, "L2");
  assert.equal(store.schedules[0].assignedSlots[0].extraHoursRequestId, "670000000000000000000099");
  assert.equal(store.schedules[0].status, "readyForStudentReview");
  assert.equal(store.offered[0].slots[0].assignedCount, 0); assert.equal(store.offered[0].slots[1].assignedCount, 1);
  assert.equal(store.slotRows[0].responseNote, "Group 2 approved");
  const decision = await service.detail(actor(0), row.id);
  assert.equal(decision.requestedMeeting?.slotId, "L1"); assert.equal(decision.requestedMeeting?.day, "Saturday");
  assert.equal(decision.approvedMeeting?.slotId, "L2"); assert.equal(decision.approvedMeeting?.startTime, "10:00");
  assert.equal(decision.resolvedByName, store.people[1].fullName);
  await assert.rejects(service.act(actor(2), row.id, { action: "approve", approvedSlotId: "L3", responseNote: "" }), /pending/);
});
test("48: stale/full/wrong-type/deadline alternatives fail; rejection retains timetable and capacity", async () => {
  const { store, service, submit, actor } = fixture(); const row = await submit();
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L3", responseNote: "" }), /no seats/);
  store.offered[0].slots[1].type = "lab";
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "" }), /required|eligible/);
  store.offered[0].slots[1].type = "lecture";
  const before = structuredClone(store.schedules), seats = structuredClone(store.offered);
  await service.act(actor(1), row.id, { action: "reject", responseNote: "Keep the assigned group" });
  assert.deepEqual(store.schedules, before); assert.deepEqual(store.offered, seats); assert.equal(store.slotRows[0].status, "rejected");
});
test("48: failure after seat movement rolls back capacities, timetable and request state", async () => {
  const { store, service, submit, actor } = fixture(); const row = await submit();
  const before = structuredClone(store.schedules), seats = structuredClone(store.offered);
  store.updateSlotChange = async () => { throw new Error("Injected decision failure"); };
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "" }), /Injected/);
  assert.deepEqual(store.schedules, before); assert.deepEqual(store.offered, seats); assert.equal(store.slotRows[0].status, "pending");
});
test("47/48: actual timetable overlaps are exposed in comparison and block approval without releasing seats", async () => {
  const { store, service, submit, actor } = fixture();
  const extra = { ...store.schedules[0].assignedSlots[0], courseCode: "CSEN 902", slotId: "OTHER", startTime: "10:00", endTime: "11:00" };
  store.schedules[0].assignedSlots.push(extra); store.schedules[0].totalCreditHours = 6;
  store.offered.push({ ...store.offered[0], id: "670000000000000000000092", courseId: "670000000000000000000093", courseCode: extra.courseCode,
    slots: [{ ...extra, groupNumber: 1, assignedCount: 1, maxCapacity: 1, remainingCapacity: 0 }] });
  const row = await submit(); const seats = structuredClone(store.offered);
  assert.equal((await service.detail(actor(1), row.id)).alternatives[0].clashes[0].courseCode, extra.courseCode);
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "" }), /overlapping/);
  assert.deepEqual(store.offered, seats); assert.equal(store.slotRows[0].status, "pending");
});
test("40/48: elapsed Cairo advising deadline blocks submission and approval; pending withdrawal/rejection remain available", async () => {
  const { store, service, submit, actor } = fixture(); const row = await submit();
  store.terms[0].advisingDeadline = "2026-11-04";
  await assert.rejects(submit(), /deadline/);
  await assert.rejects(service.act(actor(1), row.id, { action: "approve", approvedSlotId: "L2", responseNote: "" }), /deadline/);
  await service.act(actor(0), row.id, { action: "withdraw" });
  assert.equal(store.slotRows[0].status, "withdrawn");
});
test("slot-change HTTP denies foreign records, bad roles, repeated filters, unknown fields, malformed JSON and cross-origin writes", async () => {
  const { store, service, actor, submit, term } = fixture(); const row = await submit();
  const handlers = createSlotChangeHandlers(async () => actor(0), service);
  const post = (body: string, origin = "http://localhost") => new Request("http://localhost/api/slot-change-requests", { method: "POST", headers: { origin }, body });
  assert.equal((await handlers.POST(post("{"))).status, 400);
  assert.equal((await handlers.POST(post("{}", "https://evil.example"))).status, 403);
  assert.equal((await handlers.GET(new Request(`http://localhost/api/slot-change-requests?term=${term.id}&page=1&page=2`))).status, 400);
  const signedOut = createSlotChangeHandlers(async () => null, service);
  assert.equal((await signedOut.GET(new Request("http://localhost/api/slot-change-requests"))).status, 401);
  store.people[0].studentId = "99-90009";
  assert.equal((await handlers.DETAIL(new Request(`http://localhost/api/slot-change-requests/${row.id}`), { params: Promise.resolve({ id: row.id }) })).status, 404);
});
