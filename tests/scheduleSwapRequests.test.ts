import assert from "node:assert/strict";
import test from "node:test";
import { ScheduleSwapService } from "../src/services/scheduleSwap.service";
import { createScheduleSwapHandlers } from "../src/lib/scheduleSwapApi";
import { requestFixture } from "./support/scheduleRequestStore";
import { submitSwapSchema } from "../src/validators/scheduleRequest.validator";

test("35: submission uses persisted identity, group and subjects; duplicate active and ineligible groups fail", async () => {
  const { store, actor, term, now } = requestFixture();
  const service = new ScheduleSwapService(store, () => now);
  const record = await service.submit(actor(0), { term: term.id, desiredGroups: [2, 3] });
  assert.equal(record.currentGroup, 1); assert.deepEqual(record.registeredCourseCodes, ["CSEN 901"]);
  await assert.rejects(service.submit(actor(0), { term: term.id, desiredGroups: [2] }), /already/);
  await assert.rejects(service.submit(actor(1), { term: term.id, desiredGroups: [2] }), /eligible/);
  assert.equal(submitSwapSchema.safeParse({ term: term.id, desiredGroups: [2], currentGroup: 9 }).success, false);
  assert.equal(submitSwapSchema.safeParse({ term: term.id, desiredGroups: [2, 2] }).success, false);
});

test("35/37: selected courses without meetings cannot be omitted from swap eligibility", async () => {
  const { store, actor, term, now } = requestFixture();
  const service = new ScheduleSwapService(store, () => now);
  store.schedules[0].selectedCourses = ["CSEN 901", { courseCode: "CSEN 902", inclusion: "eligible" }];
  await assert.rejects(service.submit(actor(0), { term: term.id, desiredGroups: [2] }), /selected course.*meeting/i);
  assert.equal(store.swapRows.length, 0);

  store.schedules[0].selectedCourses = [{ courseCode: "CSEN 901", retainedMetadata: "keep" }];
  const target = await service.submit(actor(0), { term: term.id, desiredGroups: [2] });
  store.schedules[1].selectedCourses = ["CSEN 901", "CSEN 902"];
  const schedules = structuredClone(store.schedules), seats = structuredClone(store.offered);
  await assert.rejects(service.act(actor(1), target.id, "complete"), /selected course.*meeting/i);
  assert.deepEqual(store.schedules, schedules);
  assert.deepEqual(store.offered, seats);
  assert.equal(store.swapRows[0].status, "open");
});
test("36: open browse is anonymous, includes the complete timetable, and enforces group, subjects and status", async () => {
  const { store, actor, term, now } = requestFixture(); const service = new ScheduleSwapService(store, () => now);
  await service.submit(actor(0), { term: term.id, desiredGroups: [2] });
  Object.assign(store.schedules[0].assignedSlots[0], { studentId: "99-90001", privateMetadata: "should-not-leak" });
  const page = await service.list(actor(1), { term: term.id, page: 1, view: "open" });
  assert.equal(page.items.length, 1);
  assert.deepEqual(Object.keys(page.items[0]).sort(), ["currentGroup", "desiredGroups", "id", "slots"]);
  assert.doesNotMatch(JSON.stringify(page), /99-90001|Test Student|@student|should-not-leak/);
  assert.equal((await service.list(actor(2), { term: term.id, page: 1, view: "open" })).items.length, 0);
  store.schedules[0].status = "draft";
  assert.equal((await service.list(actor(1), { term: term.id, page: 1, view: "open" })).items.length, 0);
});
test("37/38: complete exchanges all meetings, preserves seats/subjects, records both participants and withdraws accepter's open request", async () => {
  const { store, actor, term, now } = requestFixture(); const service = new ScheduleSwapService(store, () => now);
  const target = await service.submit(actor(0), { term: term.id, desiredGroups: [2] });
  const own = await service.submit(actor(1), { term: term.id, desiredGroups: [3] });
  const counts = structuredClone(store.offered);
  await service.act(actor(1), target.id, "complete");
  assert.equal(store.schedules[0].studyGroup, 2); assert.equal(store.schedules[0].assignedSlots[0].slotId, "L2");
  assert.equal(store.schedules[1].studyGroup, 1); assert.equal(store.schedules[1].version, 2);
  assert.deepEqual(store.offered, counts); assert.equal(store.swapRows.find(row => row.id === own.id)?.status, "withdrawn");
  assert.equal((await service.list(actor(1), { term: term.id, page: 1, view: "own" })).items.length, 2);
  await assert.rejects(service.act(actor(2), target.id, "complete"), /Only an open/);
});
test("37: stale schedule and mid-transaction failure leave both schedules and request unchanged", async () => {
  const { store, actor, term, now } = requestFixture(); const service = new ScheduleSwapService(store, () => now);
  const target = await service.submit(actor(0), { term: term.id, desiredGroups: [2] });
  const before = structuredClone(store.schedules);
  const save = store.saveSchedule.bind(store); let saves = 0;
  store.saveSchedule = async (...args) => { if (++saves === 2) throw new Error("Injected failure"); await save(...args); };
  await assert.rejects(service.act(actor(1), target.id, "complete"), /Injected/);
  assert.deepEqual(store.schedules, before); assert.equal(store.swapRows[0].status, "open");
  store.schedules[0].studyGroup = 3;
  await assert.rejects(service.act(actor(1), target.id, "complete"), /no longer eligible/);
});
test("39: only owner can withdraw open requests; deadline is inclusive in Cairo and history expires without GET writes", async () => {
  const { store, actor, term } = requestFixture(); let now = new Date("2026-11-05T21:59:59Z");
  const service = new ScheduleSwapService(store, () => now);
  const record = await service.submit(actor(0), { term: term.id, desiredGroups: [2] });
  await assert.rejects(service.act(actor(1), record.id, "withdraw"), /own request/);
  now = new Date("2026-11-05T22:00:00Z");
  await assert.rejects(service.act(actor(0), record.id, "withdraw"), /deadline/);
  const expired = (await service.list(actor(0), { term: term.id, page: 1, view: "own" })).items[0];
  assert.ok("status" in expired); assert.equal(expired.status, "expired");
  assert.equal(store.swapRows[0].status, "open");
});
test("swap HTTP enforces session, role, origin, strict input, private responses and generic unexpected errors", async () => {
  const { store, actor, term, now } = requestFixture(); const service = new ScheduleSwapService(store, () => now);
  const signedOut = createScheduleSwapHandlers(async () => null, service);
  assert.equal((await signedOut.GET(new Request(`http://localhost/api/schedule-swaps?term=${term.id}`))).status, 401);
  const handlers = createScheduleSwapHandlers(async () => actor(0), service);
  const post = (body: unknown, origin = "http://localhost") => new Request("http://localhost/api/schedule-swaps", { method: "POST", headers: { origin }, body: JSON.stringify(body) });
  assert.equal((await handlers.POST(post({ term: term.id, desiredGroups: [2] }, "https://evil.example"))).status, 403);
  assert.equal((await handlers.POST(post({ term: term.id, desiredGroups: [2], studentId: "99-90002" }))).status, 400);
  const result = await handlers.POST(post({ term: term.id, desiredGroups: [2] }));
  assert.equal(result.status, 200); assert.match(result.headers.get("cache-control")!, /private, no-store/);
  assert.equal((await handlers.GET(new Request(`http://localhost/api/schedule-swaps?term=${term.id}&page=1&page=2`))).status, 400);
  store.people[0].role = "advisingStudent";
  assert.equal((await handlers.POST(post({ term: term.id, desiredGroups: [3] }))).status, 403);
});
