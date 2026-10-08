import mongoose from "mongoose";
import dns from "node:dns/promises";

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
dns.setServers(["8.8.8.8", "8.8.4.4"]);
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  const terms = await db.collection("terms").find({}, { projection: { academicYear: 1, season: 1, termStart: 1, termEnd: 1 } }).sort({ termStart: 1 }).toArray();
  const students = await db.collection("users").find({ email: /^demo.student[1-6]@/ }, { projection: { studentId: 1, email: 1, assignedAdvisorId: 1 } }).sort({ studentId: 1 }).toArray();
  const schedules = await db.collection("schedules").find({ studentId: { $in: students.map(s => s.studentId) } }, { projection: { studentId: 1, term: 1, status: 1 } }).toArray();
  const courses = await db.collection("courses").find({ creditHours: { $gt: 0 } }, { projection: { code: 1, title: 1, creditHours: 1, lectureHours: 1, tutorialHours: 1, labHours: 1 } }).limit(4).toArray();
  if (!process.argv.includes("--apply")) {
    console.log(JSON.stringify({ terms, students, schedules, courses }, null, 2));
  } else {
    if (process.env.ADVISING_FIXTURE_CONFIRM !== "advising-filters") throw new Error("Set ADVISING_FIXTURE_CONFIRM=advising-filters");
    if (students.length !== 6) throw new Error("The six demo student accounts must exist");
    const winter = terms.find(term => term.season === "Winter" && term.academicYear === "2026/2027");
    const spring = terms.find(term => term.season === "Spring");
    const advisor = await db.collection("users").findOne({ role: "advisor", accountStatus: "active", inAdvisingSystem: true });
    if (!winter || !spring || !advisor) throw new Error("Existing Winter/Spring terms and an active advisor are required");
    if (schedules.length) throw new Error("Demo students already have schedules; refusing to overwrite them");
    const session = await mongoose.startSession();
    const now = new Date();
    const fixtureTag = "advising-filter-fixtures-2026";
    try {
      await session.withTransaction(async () => {
        if (await db.collection("courses").findOne({ code: "DEMO 701" }, { session })) throw new Error("Fixture course already exists");
        const courseId = new mongoose.Types.ObjectId();
        await db.collection("courses").insertOne({ _id: courseId, code: "DEMO 701", title: "Development Advising Lab", creditHours: 4, lectureHours: 0, tutorialHours: 0, labHours: 4, totalHours: 4, courseType: "elective", faculty: "MET", placements: [{ major: "CS", semester: 7 }, { major: "DMET", semester: 7 }], prerequisites: [], offeringSeasons: ["Winter", "Spring"], fixtureTag, createdAt: now, updatedAt: now }, { session });
        for (const [term, participants, statuses] of [
          [winter, students, ["draft", "readyForStudentReview", "draft", "processed", "reopened", "readyForStudentReview"]],
          [spring, [students[2], students[4], students[5]], ["processed", "draft", "readyForStudentReview"]],
        ]) {
          const offeringId = new mongoose.Types.ObjectId();
          const slotId = `DEMO701-${term._id}-LAB1`;
          const slot = { slotId, type: "lab", groupNumber: 1, day: "Sunday", startTime: "08:15", endTime: "12:00", room: "DEV-LAB-701", maxCapacity: 30, assignedCount: participants.length, remainingCapacity: 30 - participants.length };
          await db.collection("course_offerings").insertOne({ _id: offeringId, term: term._id, academicYear: term.academicYear, season: term.season, courseId, courseCode: "DEMO 701", isPublished: true, instructors: ["Development fixture"], eligibleCohorts: [{ major: "CS", semester: 7 }, { major: "DMET", semester: 7 }], slots: [slot], fixtureTag, createdAt: now, updatedAt: now }, { session });
          for (const [index, student] of participants.entries()) {
            const status = statuses[index];
            await db.collection("schedules").insertOne({ studentId: student.studentId, term: term._id, academicYear: term.academicYear, season: term.season, studentType: "advisingStudent", studyGroup: null, status, version: status === "reopened" ? 2 : 1, reopenReason: status === "reopened" ? "Development fixture: timetable review" : null, totalCreditHours: 4, hasBachelorProject: false, validationStatus: { isValid: true, issues: [] }, assignedSlots: [{ courseCode: "DEMO 701", slotId, type: slot.type, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room }], fixtureTag, createdAt: now, updatedAt: now }, { session });
          }
          if (String(term._id) === String(winter._id)) {
            const base = { academicYear: term.academicYear, term: term._id, season: term.season, advisorId: advisor._id, submittedAt: now, resolvedAt: null, resolvedBy: null, fixtureTag, createdAt: now, updatedAt: now };
            await db.collection("mandatory_course_removal_requests").insertOne({ ...base, studentId: students[0].studentId, courseId, courseCode: "DEMO 701", reason: "firstMakeup", explanation: "Development fixture: request review of mandatory designation", status: "pending", coordinatorNote: null }, { session });
            await db.collection("slot_change_requests").insertOne({ ...base, studentId: students[1].studentId, courseId, courseOfferingId: offeringId, courseCode: "DEMO 701", currentSlotId: slotId, preferenceNote: "Development fixture: prefer another lab time", status: "pending", approvedSlotId: null, responseNote: null }, { session });
            await db.collection("extra_hours_requests").insertOne({ ...base, studentId: students[2].studentId, requestedHours: 4, courses: [{ courseId, code: "DEMO 701", creditHours: 4, isRepeat: false, pricePerHour: 800, subtotal: 3200 }], totalCost: 3200, coordinatorDecision: "pending", coordinatorNote: null, settlementOption: null, settlementStatus: null, financialRecordId: null }, { session });
          }
        }
        // Only add fixture course references; preserve account fields and assignments.
        await db.collection("users").updateMany({ _id: { $in: students.map(student => student._id) } }, { $addToSet: { "academicRecord.current": "DEMO 701" } }, { session });
        await db.collection("users").updateOne({ _id: students[0]._id }, { $addToSet: { "academicRecord.failed": "DEMO 701" } }, { session });
      });
    } finally { await session.endSession(); }
    const createdSchedules = await db.collection("schedules").find({ fixtureTag }, { projection: { studentId: 1, term: 1, status: 1 } }).toArray();
    console.log(JSON.stringify({ createdSchedules, pendingRequests: ["mandatoryCourseRemoval: 99-91001", "slotChange: 99-91002", "extraHours: 99-91003"], winter: winter._id, spring: spring._id }, null, 2));
  }
} finally {
  await mongoose.disconnect();
}
