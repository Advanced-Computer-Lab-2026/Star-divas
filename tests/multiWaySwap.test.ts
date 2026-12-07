import assert from "node:assert/strict";
import test from "node:test";
import { MultiWaySwapService } from "../src/services/multiWaySwap.service";
import { ScheduleSwapService } from "../src/services/scheduleSwap.service";
import { createMultiWaySwapHandlers } from "../src/lib/multiWaySwapApi";
import type { MultiWaySwapStore } from "../src/types/multiWaySwap.types";
import { findThreeWayCycles } from "../src/utils/multiWaySwap.utils";
import { multiWayFixture } from "./support/multiWaySwapStore";
import { navigationForRole } from "../src/utils/navigation.utils";
import { PROTECTED_PATH_ROLES } from "../src/constants/auth";

async function setup() {
  const fixture = multiWayFixture();
  let now = fixture.now;
  const service = new MultiWaySwapService(fixture.store, () => now);
  const swaps = new ScheduleSwapService(fixture.store, () => now, (store, term) => service.reconcile(store as MultiWaySwapStore, term));
  for (let i = 0; i < 3; i++) await swaps.submit(fixture.actor(i), { term: fixture.term.id, desiredGroups: [(i + 1) % 3 + 1] });
  return { ...fixture, service, swaps, id: fixture.store.proposalRows[0].id, setNow: (date: Date) => { now = date; } };
}

test("automatically detects one directed cycle, deduplicates rotations and notifies exactly three students", async () => {
  const { store, service, actor, term } = await setup();
  assert.equal(store.proposalRows.length, 1);
  assert.equal(store.notices.length, 3);
  await service.match(actor(0), term.id);
  await service.match(actor(1), term.id);
  assert.equal(store.proposalRows.length, 1);
  assert.equal(store.notices.length, 3);
  const requests = store.swapRows;
  assert.equal(findThreeWayCycles(requests).length, 1);
  assert.equal(findThreeWayCycles(requests.slice(0, 2)).length, 0);
  assert.equal(findThreeWayCycles(requests.map((r, i) => i === 2 ? { ...r, term: "other" } : r)).length, 0);
  assert.equal(findThreeWayCycles(requests.map((r, i) => i === 2 ? { ...r, registeredCourseCodes: ["OTHER"] } : r)).length, 0);
  assert.equal(findThreeWayCycles(requests.map((r, i) => i === 2 ? { ...r, requesterStudentId: requests[0].requesterStudentId } : r)).length, 0);
});

test("waits for three distinct confirmations, rotates all slots at full capacity and retains requester history", async () => {
  const { store, service, actor, id, term } = await setup();
  const before = structuredClone(store.schedules), seats = structuredClone(store.offered);
  await service.respond(actor(0), id, "confirm");
  await service.respond(actor(0), id, "confirm");
  assert.equal(store.proposalRows[0].confirmations.length, 1);
  await service.respond(actor(1), id, "confirm");
  assert.deepEqual(store.schedules, before);
  const result = await service.respond(actor(2), id, "confirm");
  assert.equal(result.status, "completed");
  assert.deepEqual(store.schedules.map(s => s.studyGroup), [2, 3, 1]);
  assert.deepEqual(store.schedules.map(s => s.assignedSlots[0].slotId), ["L2", "L3", "L1"]);
  assert.deepEqual(store.schedules.map(s => s.version), [2, 2, 2]);
  assert.deepEqual(store.offered, seats);
  assert.ok(store.swapRows.every(row => row.status === "completed"));
  assert.deepEqual(store.swapRows.map(row => row.matchedGroup), [2, 3, 1]);
  assert.equal((await service.list(actor(0), { term: term.id, page: 1 })).items[0].status, "completed");
  const completed = structuredClone(store.schedules);
  await service.respond(actor(2), id, "confirm");
  assert.deepEqual(store.schedules, completed);
});

test("declining leaves requests and schedules open and does not recreate the declined cycle", async () => {
  const { store, service, actor, id, term } = await setup();
  const before = structuredClone(store.schedules);
  await service.respond(actor(0), id, "confirm");
  await service.respond(actor(1), id, "decline");
  await service.respond(actor(2), id, "confirm");
  await service.match(actor(0), term.id);
  assert.equal(store.proposalRows.length, 1);
  assert.equal(store.proposalRows[0].status, "declined");
  assert.ok(store.swapRows.every(row => row.status === "open"));
  assert.deepEqual(store.schedules, before);
});

test("completing one directed cycle expires an overlapping reverse cycle", async () => {
  const { store, service, actor, id, term } = await setup();
  for (const request of store.swapRows) request.desiredGroups = [1, 2, 3].filter(group => group !== request.currentGroup);
  await service.match(actor(0), term.id);
  assert.equal(store.proposalRows.length, 2);
  await service.respond(actor(0), id, "confirm");
  await service.respond(actor(1), id, "confirm");
  await service.respond(actor(2), id, "confirm");
  assert.equal(store.proposalRows.find(row => row.id !== id)?.status, "expired");
});

test("proposal publication failure rolls back the originating swap submission", async () => {
  const { store, actor, term, now } = multiWayFixture();
  const service = new MultiWaySwapService(store, () => now);
  const swaps = new ScheduleSwapService(store, () => now, (transaction, id) => service.reconcile(transaction as MultiWaySwapStore, id));
  await swaps.submit(actor(0), { term: term.id, desiredGroups: [2] });
  await swaps.submit(actor(1), { term: term.id, desiredGroups: [3] });
  store.insertProposal = async () => { throw new Error("Publication unavailable"); };
  await assert.rejects(swaps.submit(actor(2), { term: term.id, desiredGroups: [1] }), /Publication/);
  assert.equal(store.swapRows.length, 2);
  assert.equal(store.proposalRows.length, 0);
});

for (const change of ["version", "withdraw", "deactivate", "courseSet", "unpublish", "deadline"] as const) {
  test(`stale proposal (${change}) expires without moving any schedules`, async () => {
    const { store, service, actor, id, setNow } = await setup();
    await service.respond(actor(0), id, "confirm");
    await service.respond(actor(1), id, "confirm");
    if (change === "version") store.schedules[0].version++;
    if (change === "withdraw") store.swapRows[0].status = "withdrawn";
    if (change === "deactivate") store.people[0].accountStatus = "inactive";
    if (change === "courseSet") store.swapRows[0].registeredCourseCodes = ["OTHER"];
    if (change === "unpublish") store.offered[0].isPublished = false;
    if (change === "deadline") setNow(new Date("2026-11-05T22:00:00Z"));
    const before = structuredClone(store.schedules);
    assert.equal((await service.respond(actor(2), id, "confirm")).status, "expired");
    assert.deepEqual(store.schedules, before);
  });
}

test("withdrawal and a competing direct swap invalidate pending cycles in the same transaction", async () => {
  const fixture = await setup();
  await fixture.swaps.act(fixture.actor(0), fixture.store.swapRows[0].id, "withdraw");
  assert.equal(fixture.store.proposalRows[0].status, "expired");
  const other = await setup();
  await other.swaps.act(other.actor(1), other.store.swapRows[0].id, "complete");
  assert.equal(other.store.proposalRows[0].status, "expired");
});

test("mid-rotation failure rolls back all schedules, request states, confirmations and notifications", async () => {
  const { store, service, actor, id } = await setup();
  await service.respond(actor(0), id, "confirm");
  await service.respond(actor(1), id, "confirm");
  const before = structuredClone({ schedules: store.schedules, requests: store.swapRows, proposals: store.proposalRows, notices: store.notices });
  const save = store.saveSchedule.bind(store); let count = 0;
  store.saveSchedule = async (...args) => { if (++count === 3) throw new Error("Injected write failure"); await save(...args); };
  await assert.rejects(service.respond(actor(2), id, "confirm"), /Injected/);
  assert.deepEqual({ schedules: store.schedules, requests: store.swapRows, proposals: store.proposalRows, notices: store.notices }, before);
});

test("responses are anonymous and GET derives expiration without writing", async () => {
  const { store, service, actor, id, setNow } = await setup();
  const data = await service.list(actor(0), { page: 1 });
  assert.equal(data.items[0].fromGroup, 1);
  assert.equal(data.items[0].toGroup, 2);
  assert.doesNotMatch(JSON.stringify(data), /99-9000|studentId|scheduleId|requestId|confirmations|@student/);
  setNow(new Date("2026-11-05T22:00:00Z"));
  assert.equal((await service.list(actor(0), { page: 1 })).items[0].status, "expired");
  assert.equal((await store.proposal(id))?.status, "pending");
});

test("HTTP rejects absent sessions, wrong roles, outsiders, forged fields, invalid IDs and cross-origin responses", async () => {
  const { store, service, actor, id } = await setup();
  const url = "http://localhost/api/student/swaps/multi-way";
  const request = (body: unknown, origin = "http://localhost") => new Request(`${url}/${id}/respond`, {
    method: "POST", headers: { origin }, body: JSON.stringify(body),
  });
  const context = { params: Promise.resolve({ proposalId: id }) };
  assert.equal((await createMultiWaySwapHandlers(async () => null, service).GET(new Request(url))).status, 401);
  const handlers = createMultiWaySwapHandlers(async () => actor(0), service);
  assert.equal((await handlers.respond(request({ action: "confirm" }, "https://evil.example"), context)).status, 403);
  assert.equal((await handlers.respond(request({ action: "confirm", studentId: "99-90002" }), context)).status, 400);
  assert.equal((await handlers.respond(request({ action: "confirm" }), { params: Promise.resolve({ proposalId: "invalid" }) })).status, 400);
  assert.equal((await handlers.GET(new Request(`${url}?page=1&page=2`))).status, 400);
  store.people.push({ ...store.people[0], id: "670000000000000000000099", studentId: "99-90099" });
  const outsider = createMultiWaySwapHandlers(async () => ({ ...actor(0), userId: store.people[3].id }), service);
  assert.equal((await outsider.respond(request({ action: "confirm" }), context)).status, 404);
  store.people[0].role = "advisingStudent";
  assert.equal((await handlers.respond(request({ action: "confirm" }), context)).status, 403);
});

test("swap workspace terms expose only own processed schedules and reject account selectors", async () => {
  const { store, service, actor, term } = await setup();
  store.terms.push({ ...term, id: "670000000000000000000099" });
  const terms = await service.terms(actor(0));
  assert.deepEqual(terms.map(item => item.id), [term.id]);
  assert.equal(terms[0].isOpen, true);
  assert.doesNotMatch(JSON.stringify(terms), /studentId|advisingDeadline|email/);
  const url = "http://localhost/api/student/swaps/multi-way/terms";
  const handlers = createMultiWaySwapHandlers(async () => actor(0), service);
  assert.equal((await handlers.terms(new Request(`${url}?studentId=99-90002`))).status, 400);
  assert.equal((await createMultiWaySwapHandlers(async () => null, service).terms(new Request(url))).status, 401);
  store.schedules[0].status = "draft";
  assert.deepEqual(await service.terms(actor(0)), []);
  store.people[0].role = "advisingStudent";
  assert.equal((await handlers.terms(new Request(url))).status, 403);
});

test("Switch groups appears directly below Transcript for Normal Students only and has a specific page guard", () => {
  const links = navigationForRole("normalStudent", "/student/swaps").links;
  const transcript = links.findIndex(link => link.href === "/student/transcript");
  assert.equal(links[transcript + 1].href, "/student/swaps");
  assert.equal(links[transcript + 1].label, "Switch groups");
  for (const role of ["advisingStudent", "advisor", "coordinator", "administrator"] as const) {
    assert.ok(!navigationForRole(role, "/student/swaps").links.some(link => link.href === "/student/swaps"));
  }
  assert.deepEqual(PROTECTED_PATH_ROLES.find(rule => "/student/swaps" === rule.prefix)?.roles, ["normalStudent"]);
});
