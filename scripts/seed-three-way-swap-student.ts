/** Add one compatible third student; never overwrite accounts, schedules or meetings. */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { Term } from "@/models/Term";
import { Schedule } from "@/models/Schedule";
import { ScheduleTemplate } from "@/models/ScheduleTemplate";
import { CourseOffering } from "@/models/CourseOffering";
import { MultiWaySwapRepository } from "@/repositories/multiWaySwap.repository";
import { completeSchedule, deadlineOpen, validateSlots } from "@/services/scheduleRequestRules.service";
import { haveSameCourseCodeSet } from "@/utils/schedule.utils";
import type { IScheduleSlot } from "@/types/slot.types";

const studentId = "99-97003";
const email = "swapthird@student.guc.edu.eg";
const fixtureTag = "three-way-swap-third-student-v1";
const apply = process.argv.includes("--apply");

async function main() {
  if (apply && process.env.THREE_WAY_STUDENT_CONFIRM !== "add-third-student") throw new Error("Explicit add-third-student confirmation required.");
  const password = process.env.THREE_WAY_STUDENT_PASSWORD;
  if (apply && (!password || password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
    throw new Error("Supply THREE_WAY_STUDENT_PASSWORD with 8–72 characters, a letter and a number.");
  }
  await connectToDatabase();
  const repository = new MultiWaySwapRepository();
  const termRow = await Term.findOne({ academicYear: "2027/2028", season: "Winter" }).lean().exec();
  assert.ok(termRow, "Winter 2027/2028 must exist.");
  const term = (await repository.term(String(termRow._id)))!;
  assert.ok(deadlineOpen(term, "swapDeadline", new Date()), "The swap deadline must still be open.");
  assert.equal(await User.countDocuments({ $or: [{ studentId }, { email }] }), 0, "Refusing to overwrite an existing student.");
  assert.equal(await ScheduleTemplate.countDocuments({ term: term.id, studyGroup: 3, major: "CS", semester: 7 }), 0, "Refusing to overwrite Group 3.");
  const existing: Array<Awaited<ReturnType<typeof completeSchedule>>> = [];
  for (const id of ["64-10002", "64-10003"]) {
    const person = await repository.person(id, true);
    assert.ok(person && person.role === "normalStudent" && person.accountStatus === "active");
    existing.push(await completeSchedule(repository, person, term, "processed"));
  }
  const codes = ["CSEN 701", "CSEN 702", "CSEN 703", "CSEN 704"];
  for (const entry of existing) assert.ok(haveSameCourseCodeSet(entry.schedule.assignedSlots.map(s => s.courseCode), codes));
  assert.deepEqual(existing.map(entry => entry.schedule.studyGroup), [1, 2]);
  const offerings = await repository.offerings(term.id, codes);
  const plans: Array<{ code: string; type: IScheduleSlot["type"]; day: IScheduleSlot["day"]; start: string; end: string }> = [
    { code: codes[0], type: "lecture", day: "Sunday", start: "08:15", end: "09:45" },
    { code: codes[0], type: "tutorial", day: "Sunday", start: "10:00", end: "11:30" },
    { code: codes[1], type: "lecture", day: "Monday", start: "08:15", end: "09:45" },
    { code: codes[1], type: "tutorial", day: "Monday", start: "10:00", end: "11:30" },
    { code: codes[2], type: "lecture", day: "Wednesday", start: "08:15", end: "09:45" },
    { code: codes[2], type: "tutorial", day: "Wednesday", start: "10:00", end: "11:30" },
    { code: codes[3], type: "lab", day: "Thursday", start: "08:15", end: "09:45" },
    { code: codes[3], type: "lab", day: "Thursday", start: "10:00", end: "11:30" },
  ];
  const additions = new Map<string, typeof offerings[number]["slots"]>();
  const slots: IScheduleSlot[] = [];
  for (const [index, plan] of plans.entries()) {
    const offering = offerings.find(row => row.courseCode === plan.code)!;
    assert.ok(offering, "Every registered course requires a unique published offering.");
    const reuse = index === 0 ? offering.slots.find(slot => slot.groupNumber === 3 && slot.type === "lecture"
      && slot.day === plan.day && slot.startTime === plan.start && slot.endTime === plan.end) : undefined;
    const slot = reuse ?? { slotId: `SWAP3-${plan.code.replaceAll(" ", "")}-${plan.type}-${index}`, type: plan.type,
      groupNumber: 3, day: plan.day, startTime: plan.start, endTime: plan.end, room: `Swap demo G3 ${index + 1}`,
      maxCapacity: 30, assignedCount: 0, remainingCapacity: 30 };
    assert.ok(slot.remainingCapacity > 0, "Every assigned meeting must have a seat.");
    if (!reuse) {
      assert.ok(!offering.slots.some(existingSlot => existingSlot.slotId === slot.slotId), "Refusing to overwrite a meeting.");
      additions.set(offering.id, [...(additions.get(offering.id) ?? []), slot]);
      offering.slots.push(slot);
    }
    slots.push({ courseCode: plan.code, slotId: slot.slotId, type: slot.type, day: slot.day,
      startTime: slot.startTime, endTime: slot.endTime, room: slot.room });
  }
  validateSlots(slots, offerings, term);
  const report = { studentId, email, group: 3, term: `${term.season} ${term.academicYear}`, termId: term.id,
    courses: codes, meetingCount: slots.length, newMeetings: [...additions.values()].flat().length };
  if (!apply) { console.log(JSON.stringify({ mode: "dry-run", ...report }, null, 2)); return; }
  const passwordHash = await bcrypt.hash(password!, 10);
  const beforeSchedules = await Schedule.collection.find({ term: new Types.ObjectId(term.id), studentId: { $in: ["64-10002", "64-10003"] } }).sort({ studentId: 1 }).toArray();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Serialize against term/deadline changes before accepting the captured prerequisites.
      const locked = await Term.collection.updateOne({ _id: termRow._id, swapDeadline: termRow.swapDeadline }, { $inc: { __v: 1 } }, { session });
      assert.equal(locked.matchedCount, 1);
      for (const offering of offerings) {
        const added = additions.get(offering.id) ?? [];
        if (added.length) {
          const result = await CourseOffering.updateOne({ _id: offering.id, isPublished: true,
            "slots.slotId": { $nin: added.map(slot => slot.slotId) } }, { $push: { slots: { $each: added } } }, { session, runValidators: true });
          assert.equal(result.modifiedCount, 1, "Offering changed; nothing will be committed.");
        }
        for (const slot of slots.filter(row => row.courseCode === offering.courseCode)) {
          const result = await CourseOffering.updateOne({ _id: offering.id, isPublished: true,
            slots: { $elemMatch: { slotId: slot.slotId, remainingCapacity: { $gt: 0 } } } },
          { $inc: { "slots.$.assignedCount": 1, "slots.$.remainingCapacity": -1 } }, { session });
          assert.equal(result.modifiedCount, 1, "Seat unavailable; nothing will be committed.");
        }
      }
      await User.create([{ fullName: "Three Way Swap Tester", email, studentId, passwordHash, role: "normalStudent", accountStatus: "active",
        faculty: "MET", major: "CS", currentSemester: 7, studyGroup: 3, academicStanding: "good", inAdvisingSystem: false,
        walletBalance: 0, academicRecord: { completedHours: 0, completed: [], current: codes, remaining: [], failed: [], unattended: [] } }], { session });
      await Schedule.create([{ studentId, term: term.id, academicYear: term.academicYear, season: term.season,
        studentType: "normalStudent", studyGroup: 3, status: "processed", version: 1, totalCreditHours: existing[0].schedule.totalCreditHours,
        validationStatus: { isValid: true, issues: [] }, assignedSlots: slots }], { session });
      await ScheduleTemplate.create([{ term: term.id, academicYear: term.academicYear, season: term.season,
        faculty: "MET", major: "CS", semester: 7, studyGroup: 3, isPublished: true, slots }], { session });
      // Validate the persisted result using the application's actual eligibility checks before commit.
      const store = new MultiWaySwapRepository(session);
      const person = await store.person(studentId, true);
      assert.ok(person);
      await completeSchedule(store, person, term, "processed");
      const unchanged = await Schedule.collection.find({ term: new Types.ObjectId(term.id), studentId: { $in: ["64-10002", "64-10003"] } }, { session }).sort({ studentId: 1 }).toArray();
      assert.deepEqual(unchanged, beforeSchedules);
    });
  } finally { await session.endSession(); }
  const created = await User.findOne({ studentId }).select("passwordHash").lean().exec();
  assert.ok(created && await bcrypt.compare(password!, created.passwordHash));
  console.log(JSON.stringify({ mode: "created-and-verified", fixtureTag, ...report }, null, 2));
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Student creation failed."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
