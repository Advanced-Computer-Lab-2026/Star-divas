/** Add the first/second swap testers using published templates and transactional seats. */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { Term } from "@/models/Term";
import { Schedule } from "@/models/Schedule";
import { CourseOffering } from "@/models/CourseOffering";
import { MultiWaySwapRepository } from "@/repositories/multiWaySwap.repository";
import { completeSchedule, courseCodes, deadlineOpen, validateSlots } from "@/services/scheduleRequestRules.service";
import { haveSameCourseCodeSet } from "@/utils/schedule.utils";
import type { IOfferingSlot } from "@/types/slot.types";

const accounts = [
  { fullName: "swapfirst", email: "swapfirst@student.guc.edu.eg", studentId: "99-97001", group: 1 },
  { fullName: "swapsecond", email: "swapsecond@student.guc.edu.eg", studentId: "99-97002", group: 2 },
];
const apply = process.argv.includes("--apply");

async function main() {
  if (apply && process.env.THREE_WAY_PAIR_CONFIRM !== "add-first-second") throw new Error("Explicit add-first-second confirmation required.");
  const password = process.env.THREE_WAY_STUDENT_PASSWORD;
  if (apply && (!password || password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
    throw new Error("Supply a valid THREE_WAY_STUDENT_PASSWORD through the environment.");
  }
  await connectToDatabase();
  const repository = new MultiWaySwapRepository();
  const termRow = await Term.findOne({ academicYear: "2027/2028", season: "Winter" }).lean().exec();
  assert.ok(termRow);
  const term = (await repository.term(String(termRow._id)))!;
  assert.ok(deadlineOpen(term, "swapDeadline", new Date()), "The swap window must remain open.");
  const third = await repository.person("99-97003", true);
  assert.ok(third && third.role === "normalStudent" && third.accountStatus === "active", "Create swapthird first.");
  const thirdSchedule = (await completeSchedule(repository, third, term, "processed")).schedule;
  assert.equal(thirdSchedule.studyGroup, 3, "The third tester must still occupy Group 3.");
  const codes = courseCodes(thirdSchedule);
  const templates = await repository.templates(term.id);
  const offerings = await repository.offerings(term.id, codes);
  const plans = accounts.map(account => {
    const matching = templates.filter(template => template.studyGroup === account.group
      && template.major === "CS" && template.semester === 7 && haveSameCourseCodeSet(template.slots.map(slot => slot.courseCode), codes));
    assert.equal(matching.length, 1, "A unique compatible published group template is required.");
    validateSlots(matching[0].slots, offerings, term);
    return { ...account, slots: matching[0].slots };
  });
  assert.equal(await User.countDocuments({ $or: [{ studentId: { $in: accounts.map(a => a.studentId) } },
    { email: { $in: accounts.map(a => a.email) } }] }), 0, "Refusing to overwrite existing accounts.");
  for (const plan of plans) for (const slot of plan.slots) {
    const meeting = offerings.find(offering => offering.courseCode === slot.courseCode)?.slots.find(meeting => meeting.slotId === slot.slotId);
    assert.ok(meeting && meeting.remainingCapacity > 0, "Every meeting must have an available seat.");
  }
  const summary = { term: `${term.season} ${term.academicYear}`, termId: term.id, courses: codes,
    students: plans.map(({ slots, ...account }) => ({ ...account, meetings: slots.length })) };
  if (!apply) { console.log(JSON.stringify({ mode: "dry-run", ...summary }, null, 2)); return; }
  const passwordHash = await bcrypt.hash(password!, 10);
  const source = await User.findOne({ studentId: "64-10002" }).select("academicRecord gpa").lean().exec();
  assert.ok(source?.academicRecord);
  const db = mongoose.connection.db!;
  const beforeUsers = await db.collection("users").find({ studentId: { $nin: accounts.map(a => a.studentId) } }).sort({ _id: 1 }).toArray();
  const beforeSchedules = await db.collection("schedules").find({}).sort({ _id: 1 }).toArray();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const lock = await Term.collection.updateOne({ _id: termRow._id, swapDeadline: termRow.swapDeadline }, { $inc: { __v: 1 } }, { session });
      assert.equal(lock.matchedCount, 1);
      for (const plan of plans) {
        for (const slot of plan.slots) {
          const offering = offerings.find(offering => offering.courseCode === slot.courseCode)!;
          const result = await CourseOffering.updateOne({ _id: offering.id, isPublished: true,
            slots: { $elemMatch: { slotId: slot.slotId, remainingCapacity: { $gt: 0 }, type: slot.type,
              day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room } } },
          { $inc: { "slots.$.assignedCount": 1, "slots.$.remainingCapacity": -1 } }, { session });
          assert.equal(result.modifiedCount, 1, "Meeting changed or filled; neither account will be created.");
        }
        await User.create([{ fullName: plan.fullName, email: plan.email, studentId: plan.studentId, passwordHash,
          role: "normalStudent", accountStatus: "active", faculty: "MET", major: "CS", currentSemester: 7,
          studyGroup: plan.group, academicStanding: "good", gpa: source.gpa ?? 3.25, walletBalance: 0,
          inAdvisingSystem: false, workflowStatus: "scheduleAssigned", workflowUpdatedAt: new Date(),
          academicRecord: { completedHours: source.academicRecord!.completedHours,
            completed: source.academicRecord!.completed, current: codes, remaining: source.academicRecord!.remaining,
            failed: [], unattended: [] } }], { session });
        await Schedule.create([{ studentId: plan.studentId, term: term.id, academicYear: term.academicYear,
          season: term.season, studentType: "normalStudent", studyGroup: plan.group, status: "processed", version: 1,
          totalCreditHours: thirdSchedule.totalCreditHours, validationStatus: { isValid: true, issues: [] },
          assignedSlots: plan.slots }], { session });
        const store = new MultiWaySwapRepository(session);
        const person = await store.person(plan.studentId, true);
        assert.ok(person);
        await completeSchedule(store, person, term, "processed");
      }
      const existingUsers = await db.collection("users").find({ _id: { $in: beforeUsers.map(row => row._id) } }, { session }).sort({ _id: 1 }).toArray();
      assert.deepEqual(existingUsers, beforeUsers, "Existing student accounts must remain unchanged.");
      const existingSchedules = await db.collection("schedules").find({ _id: { $in: beforeSchedules.map(row => row._id) } }, { session }).sort({ _id: 1 }).toArray();
      assert.deepEqual(existingSchedules, beforeSchedules, "Existing schedules must remain unchanged.");
    });
  } finally { await session.endSession(); }
  for (const account of accounts) {
    const user = await User.findOne({ studentId: account.studentId }).select("passwordHash").lean().exec();
    assert.ok(user && await bcrypt.compare(password!, user.passwordHash));
    const person = await repository.person(account.studentId, true);
    assert.ok(person);
    await completeSchedule(repository, person, term, "processed");
  }
  const termId = new Types.ObjectId(term.id);
  for (const plan of plans) for (const slot of plan.slots) {
    const offering = await CourseOffering.collection.findOne({ term: termId, courseCode: slot.courseCode });
    const meeting = offering!.slots.find((meeting: IOfferingSlot) => meeting.slotId === slot.slotId)!;
    const enrolled = await Schedule.collection.countDocuments({ term: termId,
      assignedSlots: { $elemMatch: { courseCode: slot.courseCode, slotId: slot.slotId } } });
    assert.equal(meeting.assignedCount, enrolled, "Recorded meeting occupancy must match actual schedules.");
    assert.equal(meeting.remainingCapacity, meeting.maxCapacity - meeting.assignedCount);
  }
  console.log(JSON.stringify({ mode: "created-and-verified", ...summary }, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Swap testers could not be created."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
