/** Reset only the dedicated swap testers; preserve other schedules/requests and seat counts. */
import assert from "node:assert/strict";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { MultiWaySwapRepository } from "@/repositories/multiWaySwap.repository";
import { completeSchedule, courseCodes, validateSlots } from "@/services/scheduleRequestRules.service";
import { haveSameCourseCodeSet } from "@/utils/schedule.utils";
import type { IScheduleSlot } from "@/types/slot.types";

const ids = ["99-97001", "99-97002", "99-97003"];
const term = new Types.ObjectId("6b0d32a49318b0a347f99e78");
const slotBag = (slots: IScheduleSlot[]) => slots.map(slot => `${slot.courseCode}:${slot.slotId}`).sort();

async function main() {
  assert.equal(process.env.THREE_WAY_RESET_CONFIRM, "reset-testers", "Explicit reset-testers confirmation required.");
  await connectToDatabase();
  const db = mongoose.connection.db!;
  const others = await db.collection("schedules").find({ studentId: { $nin: ids } }).sort({ _id: 1 }).toArray();
  const otherRequests = await db.collection("schedule_swap_requests").find({ requesterStudentId: { $nin: ids } }).sort({ _id: 1 }).toArray();
  const beforeSeats = await db.collection("course_offerings").find({ term }, { projection: { slots: 1 } }).sort({ _id: 1 }).toArray();
  const session = await mongoose.startSession();
  let removedRequests = 0, removedProposals = 0, removedNotifications = 0;
  try {
    await session.withTransaction(async () => {
      const store = new MultiWaySwapRepository(session);
      await store.lockTerm(String(term));
      const termRecord = (await store.term(String(term)))!;
      const templates = await store.templates(String(term));
      const plans = [];
      for (const [index, studentId] of ids.entries()) {
        const person = await store.person(studentId, true);
        assert.ok(person && person.role === "normalStudent" && person.accountStatus === "active");
        const { schedule, offerings } = await completeSchedule(store, person, termRecord, "processed");
        const candidates = templates.filter(template => template.studyGroup === index + 1 && template.major === "CS"
          && template.semester === 7 && haveSameCourseCodeSet(template.slots.map(slot => slot.courseCode), courseCodes(schedule)));
        assert.equal(candidates.length, 1, "Exactly one original group template is required.");
        validateSlots(candidates[0].slots, offerings, termRecord);
        plans.push({ person, schedule, original: candidates[0] });
      }
      assert.deepEqual(slotBag(plans.flatMap(plan => plan.schedule.assignedSlots)), slotBag(plans.flatMap(plan => plan.original.slots)),
        "The original timetables must be a rotation of the existing seats; do not alter capacity counts.");
      const requests = await db.collection("schedule_swap_requests").find({ $or: [
        { requesterStudentId: { $in: ids } }, { matchedWithStudentId: { $in: ids } },
      ] }, { session }).toArray();
      assert.ok(requests.every(request => ids.includes(request.requesterStudentId) && String(request.term) === String(term)),
        "Unrelated counterpart history or another term needs separate review.");
      const proposals = await db.collection("multi_way_swap_proposals").find({ "participants.studentId": { $in: ids } }, { session }).toArray();
      assert.ok(proposals.every(proposal => String(proposal.term) === String(term)));
      for (const plan of plans) {
        if (plan.schedule.studyGroup !== plan.original.studyGroup
          || JSON.stringify(slotBag(plan.schedule.assignedSlots)) !== JSON.stringify(slotBag(plan.original.slots))) {
          await store.saveSchedule({ ...plan.schedule, studyGroup: plan.original.studyGroup, assignedSlots: plan.original.slots }, plan.schedule.version);
        }
        await store.touchPerson(plan.person, plan.original.studyGroup);
        await completeSchedule(store, plan.person, termRecord, "processed");
      }
      const entityIds = [...requests, ...proposals].map(row => row._id);
      if (entityIds.length) removedNotifications = (await db.collection("notifications").deleteMany({
        "relatedEntity.entityId": { $in: entityIds },
        "relatedEntity.entityType": { $in: ["schedule_swap_request", "multi_way_swap_proposal"] },
      }, { session })).deletedCount;
      removedProposals = (await db.collection("multi_way_swap_proposals").deleteMany({ _id: { $in: proposals.map(row => row._id) } }, { session })).deletedCount;
      removedRequests = (await db.collection("schedule_swap_requests").deleteMany({ _id: { $in: requests.map(row => row._id) } }, { session })).deletedCount;
      assert.deepEqual(await db.collection("schedules").find({ studentId: { $nin: ids } }, { session }).sort({ _id: 1 }).toArray(), others);
      assert.deepEqual(await db.collection("schedule_swap_requests").find({ requesterStudentId: { $nin: ids } }, { session }).sort({ _id: 1 }).toArray(), otherRequests);
      assert.deepEqual(await db.collection("course_offerings").find({ term }, { projection: { slots: 1 }, session }).sort({ _id: 1 }).toArray(), beforeSeats);
    });
  } finally { await session.endSession(); }
  const people = await db.collection("users").find({ studentId: { $in: ids } }, { projection: { studentId: 1, studyGroup: 1 } }).sort({ studentId: 1 }).toArray();
  const schedules = await db.collection("schedules").find({ term, studentId: { $in: ids } }, { projection: { studentId: 1, studyGroup: 1, status: 1 } }).sort({ studentId: 1 }).toArray();
  assert.deepEqual(people.map(person => person.studyGroup), [1, 2, 3]);
  assert.deepEqual(schedules.map(schedule => schedule.studyGroup), [1, 2, 3]);
  assert.equal(await db.collection("schedule_swap_requests").countDocuments({ $or: [
    { requesterStudentId: { $in: ids } }, { matchedWithStudentId: { $in: ids } },
  ] }), 0);
  assert.equal(await db.collection("multi_way_swap_proposals").countDocuments({ "participants.studentId": { $in: ids } }), 0);
  console.log(JSON.stringify({ resetVerified: true, term: "Winter 2027/2028", students: people,
    removedRequests, removedProposals, removedNotifications, otherSchedulesAndRequestsPreserved: true, seatCountsUnchanged: true }, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Reset failed."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
