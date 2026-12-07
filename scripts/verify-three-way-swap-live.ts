/** Exercise the three dedicated testers, then reset only this run's switching activity. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { MultiWaySwapRepository } from "@/repositories/multiWaySwap.repository";
import { MultiWaySwapService } from "@/services/multiWaySwap.service";
import { ScheduleSwapService } from "@/services/scheduleSwap.service";
import { completeSchedule, deadlineOpen } from "@/services/scheduleRequestRules.service";
import type { MultiWaySwapStore } from "@/types/multiWaySwap.types";
import type { RequestActor } from "@/types/scheduleRequest.types";

async function main() {
  assert.equal(process.env.THREE_WAY_LIVE_CONFIRM, "test-and-reset", "Explicit test-and-reset confirmation required.");
  await connectToDatabase();
  const db = mongoose.connection.db!;
  const ids = ["99-97001", "99-97002", "99-97003"];
  const term = new Types.ObjectId("6b0d32a49318b0a347f99e78");
  const repository = new MultiWaySwapRepository();
  const termRecord = (await repository.term(String(term)))!;
  assert.ok(deadlineOpen(termRecord, "swapDeadline", new Date()));
  const people = await db.collection("users").find({ studentId: { $in: ids } },
    { projection: { studentId: 1, studyGroup: 1, role: 1, accountStatus: 1 } }).sort({ studentId: 1 }).toArray();
  const schedules = await db.collection("schedules").find({ term, studentId: { $in: ids } }).sort({ studentId: 1 }).toArray();
  assert.equal(people.length, 3); assert.equal(schedules.length, 3);
  assert.deepEqual(people.map(p => p.studyGroup), [1, 2, 3]);
  assert.deepEqual(schedules.map(s => s.studyGroup), [1, 2, 3]);
  const subjects = schedules.map(schedule => [...new Set(schedule.assignedSlots.map((slot: { courseCode: string }) => slot.courseCode))].sort());
  assert.deepEqual(subjects[0], subjects[1]);
  assert.deepEqual(subjects[1], subjects[2]);
  const timetables = schedules.map(schedule => JSON.stringify(schedule.assignedSlots.map((slot: {
    courseCode: string; day: string; startTime: string; endTime: string;
  }) => [slot.courseCode, slot.day, slot.startTime, slot.endTime]).sort()));
  assert.equal(new Set(timetables).size, 3, "All three testers must have visibly different timetables with the same subjects.");
  assert.equal(await db.collection("schedule_swap_requests").countDocuments({ term, requesterStudentId: { $in: ids } }), 0,
    "Testers already have request history; refusing to remove user-created activity.");
  assert.equal(await db.collection("multi_way_swap_proposals").countDocuments({ term }), 0,
    "Existing proposals require separate review before running this cleanup test.");
  const previousRequests = await db.collection("schedule_swap_requests").find({ term }).sort({ _id: 1 }).toArray();
  const offeringSlots = await db.collection("course_offerings").find({ term }, { projection: { slots: 1 } }).sort({ _id: 1 }).toArray();
  const backup = join(tmpdir(), `acl-three-way-reset-${randomUUID()}.json`);
  await writeFile(backup, JSON.stringify({ term: String(term), people, schedules }, null, 2), { flag: "wx" });
  console.log(`Recovery snapshot (no credentials): ${backup}`);
  const service = new MultiWaySwapService(repository);
  const swaps = new ScheduleSwapService(repository, undefined, (store, id) => service.reconcile(store as MultiWaySwapStore, id));
  const actors: RequestActor[] = people.map(p => ({ userId: String(p._id), studentId: p.studentId,
    role: "normalStudent", accountStatus: "active" }));
  const startedAt = new Date();
  let browser: Awaited<ReturnType<typeof import("./support/threeWaySwapBrowser").threeWaySwapBrowser>> | undefined;
  let passed = false;
  try {
    const requests = [];
    for (let index = 0; index < 3; index++) {
      requests.push(await swaps.submit(actors[index], { term: String(term), desiredGroups: [(index + 1) % 3 + 1] }));
    }
    const own = await service.list(actors[0], { term: String(term), page: 1 });
    const proposal = (await repository.proposals(String(term))).find(p => p.status === "pending"
      && p.participants.every(participant => ids.includes(participant.studentId)));
    assert.ok(proposal, "Automatic matching must find the dedicated 1 → 2 → 3 → 1 cycle.");
    assert.ok(own.items.some(item => item.id === proposal.id));
    const recipients = people.map(p => p._id);
    assert.equal(await db.collection("notifications").countDocuments({ recipientId: { $in: recipients },
      eventKey: `multi-way-swap:${proposal.id}:pending` }), 3);
    if (process.env.THREE_WAY_BROWSER_BASE_URL) {
      const { threeWaySwapBrowser } = await import("./support/threeWaySwapBrowser");
      browser = await threeWaySwapBrowser(process.env.THREE_WAY_BROWSER_BASE_URL, String(term), proposal.id);
      await browser.confirmFirst();
    }
    await service.respond(actors[0], proposal.id, "confirm");
    await service.respond(actors[0], proposal.id, "confirm");
    assert.equal((await repository.proposal(proposal.id))!.confirmations.length, 1);
    await service.respond(actors[1], proposal.id, "confirm");
    assert.deepEqual(await db.collection("schedules").find({ term, studentId: { $in: ids } }).sort({ studentId: 1 }).toArray(), schedules,
      "Schedules must remain unchanged before the third distinct confirmation.");
    await browser?.confirmFinal();
    const result = await service.respond(actors[2], proposal.id, "confirm");
    assert.equal(result.status, "completed");
    const rotated = await db.collection("schedules").find({ term, studentId: { $in: ids } }).sort({ studentId: 1 }).toArray();
    assert.deepEqual(rotated.map(s => s.studyGroup), [2, 3, 1]);
    for (let index = 0; index < 3; index++) {
      assert.deepEqual(rotated[index].assignedSlots, schedules[(index + 1) % 3].assignedSlots);
      assert.equal(rotated[index].version, schedules[index].version + 1);
    }
    assert.equal(await db.collection("schedule_swap_requests").countDocuments({ _id: { $in: requests.map(r => new Types.ObjectId(r.id)) }, status: "completed" }), 3);
    assert.equal(await db.collection("notifications").countDocuments({ recipientId: { $in: recipients },
      eventKey: `multi-way-swap:${proposal.id}:completed` }), 3);
    assert.deepEqual(await db.collection("course_offerings").find({ term }, { projection: { slots: 1 } }).sort({ _id: 1 }).toArray(), offeringSlots);
    await service.respond(actors[2], proposal.id, "confirm");
    assert.deepEqual(await db.collection("schedules").find({ term, studentId: { $in: ids } }).sort({ studentId: 1 }).toArray(), rotated);
    console.log("PASS: automatic cycle, three notifications, distinct confirmations, full rotation, unchanged seats and idempotent completion.");
    passed = true;
  } finally {
    await browser?.close();
    const runRequests = await db.collection("schedule_swap_requests").find({ term, requesterStudentId: { $in: ids }, submittedAt: { $gte: startedAt } }).toArray();
    const requestIds = runRequests.map(r => r._id);
    const runProposals = requestIds.length ? await db.collection("multi_way_swap_proposals").find({ term,
      "participants.requestId": { $in: requestIds } }).toArray() : [];
    const proposalIds = runProposals.map(p => p._id);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await db.collection("terms").updateOne({ _id: term }, { $inc: { __v: 1 } }, { session });
        for (const [index, original] of schedules.entries()) {
          const current = await db.collection("schedules").findOne({ _id: original._id }, { session });
          assert.ok(current && current.status === "processed");
          assert.ok(current.version === original.version || current.version === original.version + 1,
            "Concurrent schedule change detected; preserve the recovery snapshot and inspect manually.");
          assert.deepEqual(current.assignedSlots, current.version === original.version
            ? original.assignedSlots : schedules[(index + 1) % 3].assignedSlots);
          if (current.version !== original.version) {
            const restored = await db.collection("schedules").updateOne({ _id: original._id, version: current.version },
              { $set: { studyGroup: original.studyGroup, assignedSlots: original.assignedSlots, updatedAt: new Date() }, $inc: { version: 1 } }, { session });
            assert.equal(restored.modifiedCount, 1);
          }
          await db.collection("users").updateOne({ _id: people[index]._id },
            { $set: { studyGroup: people[index].studyGroup, updatedAt: new Date() }, $inc: { advisorRevision: 1 } }, { session });
        }
        const entities = [...requestIds, ...proposalIds];
        if (entities.length) await db.collection("notifications").deleteMany({
          "relatedEntity.entityId": { $in: entities }, "relatedEntity.entityType": { $in: ["schedule_swap_request", "multi_way_swap_proposal"] },
        }, { session });
        if (proposalIds.length) await db.collection("multi_way_swap_proposals").deleteMany({ term, _id: { $in: proposalIds } }, { session });
        if (requestIds.length) await db.collection("schedule_swap_requests").deleteMany({ term, _id: { $in: requestIds } }, { session });
      });
    } finally { await session.endSession(); }
    const resetSchedules = await db.collection("schedules").find({ term, studentId: { $in: ids } }).sort({ studentId: 1 }).toArray();
    assert.deepEqual(resetSchedules.map(s => s.studyGroup), [1, 2, 3]);
    for (let index = 0; index < 3; index++) assert.deepEqual(resetSchedules[index].assignedSlots, schedules[index].assignedSlots);
    assert.equal(await db.collection("schedule_swap_requests").countDocuments({ term, requesterStudentId: { $in: ids } }), 0);
    assert.equal(await db.collection("multi_way_swap_proposals").countDocuments({ term, "participants.studentId": { $in: ids } }), 0);
    assert.equal(await db.collection("notifications").countDocuments({ "relatedEntity.entityId": { $in: [...requestIds, ...proposalIds] } }), 0);
    assert.deepEqual((await db.collection("users").find({ studentId: { $in: ids } },
      { projection: { studyGroup: 1 } }).sort({ studentId: 1 }).toArray()).map(p => p.studyGroup), [1, 2, 3]);
    assert.deepEqual(await db.collection("schedule_swap_requests").find({ term }).sort({ _id: 1 }).toArray(), previousRequests);
    assert.deepEqual(await db.collection("course_offerings").find({ term }, { projection: { slots: 1 } }).sort({ _id: 1 }).toArray(), offeringSlots);
    for (const actor of actors) {
      const person = await repository.person(actor.userId);
      assert.ok(person);
      await completeSchedule(repository, person, termRecord, "processed");
    }
    await unlink(backup);
    console.log(JSON.stringify({ testPassed: passed, resetVerified: true, groups: [1, 2, 3], requestsRemaining: 0, proposalsRemaining: 0,
      term: "Winter 2027/2028", existingOtherRequestsPreserved: previousRequests.length }, null, 2));
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Live verification failed."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
