import mongoose from "mongoose";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required");

const apply = process.argv.includes("--apply");
if (apply && process.env.SCHEDULE_FIXTURE_CONFIRM !== "student-schedule") {
  throw new Error("Set SCHEDULE_FIXTURE_CONFIRM=student-schedule before using --apply");
}

const fixtureTag = "student-schedule-31-34-49-v1";
const academicYear = "2026/2027";
const season = "Winter";
const courseDefinitions = [
  {
    code: "DEMO 731",
    title: "Distributed Application Engineering",
    lectureHours: 2,
    tutorialHours: 1,
    labHours: 1,
  },
  {
    code: "DEMO 732",
    title: "Cloud Systems Laboratory",
    lectureHours: 2,
    tutorialHours: 0,
    labHours: 2,
  },
  {
    code: "DEMO 733",
    title: "Software Quality Engineering",
    lectureHours: 2,
    tutorialHours: 2,
    labHours: 0,
  },
];

const groupOneSlots = [
  { courseCode: "DEMO 731", slotId: "DEMO731-G71-L", type: "lecture", day: "Sunday", startTime: "08:15", endTime: "09:45", room: "C3.201" },
  { courseCode: "DEMO 731", slotId: "DEMO731-G71-T", type: "tutorial", day: "Tuesday", startTime: "10:00", endTime: "11:30", room: "C3.202" },
  { courseCode: "DEMO 731", slotId: "DEMO731-G71-B", type: "lab", day: "Thursday", startTime: "12:00", endTime: "13:30", room: "D4.101" },
  { courseCode: "DEMO 732", slotId: "DEMO732-G71-L", type: "lecture", day: "Monday", startTime: "10:00", endTime: "11:30", room: "H1" },
  { courseCode: "DEMO 732", slotId: "DEMO732-G71-B", type: "lab", day: "Wednesday", startTime: "12:00", endTime: "15:00", room: "D4.203" },
  { courseCode: "DEMO 733", slotId: "DEMO733-G71-L", type: "lecture", day: "Tuesday", startTime: "12:00", endTime: "13:30", room: "C7.101" },
  { courseCode: "DEMO 733", slotId: "DEMO733-G71-T", type: "tutorial", day: "Thursday", startTime: "10:00", endTime: "11:30", room: "C7.102" },
];

const groupTwoSlots = [
  { courseCode: "DEMO 731", slotId: "DEMO731-G72-L", type: "lecture", day: "Monday", startTime: "08:15", endTime: "09:45", room: "C3.203" },
  { courseCode: "DEMO 731", slotId: "DEMO731-G72-T", type: "tutorial", day: "Wednesday", startTime: "10:00", endTime: "11:30", room: "C3.204" },
  { courseCode: "DEMO 731", slotId: "DEMO731-G72-B", type: "lab", day: "Saturday", startTime: "12:00", endTime: "13:30", room: "D4.102" },
  { courseCode: "DEMO 732", slotId: "DEMO732-G72-L", type: "lecture", day: "Sunday", startTime: "10:00", endTime: "11:30", room: "H2" },
  { courseCode: "DEMO 732", slotId: "DEMO732-G72-B", type: "lab", day: "Tuesday", startTime: "14:00", endTime: "17:00", room: "D4.204" },
  { courseCode: "DEMO 733", slotId: "DEMO733-G72-L", type: "lecture", day: "Wednesday", startTime: "12:00", endTime: "13:30", room: "C7.103" },
  { courseCode: "DEMO 733", slotId: "DEMO733-G72-T", type: "tutorial", day: "Saturday", startTime: "10:00", endTime: "11:30", room: "C7.104" },
];

function offeringSlots(courseCode) {
  return [...groupOneSlots, ...groupTwoSlots]
    .filter((slot) => slot.courseCode === courseCode)
    .map((slot) => ({
      slotId: slot.slotId,
      type: slot.type,
      groupNumber: slot.slotId.includes("G71") ? 71 : 72,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      maxCapacity: 30,
      assignedCount: slot.slotId.includes("G71") ? 2 : 0,
      remainingCapacity: slot.slotId.includes("G71") ? 28 : 30,
    }));
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
try {
  const database = mongoose.connection.db;
  const users = database.collection("users");
  const [normalStudent, advisingStudent, advisor] = await Promise.all([
    users.findOne({ email: "demo.student1@student.guc.edu.eg" }),
    users.findOne({ email: "demo.student2@student.guc.edu.eg" }),
    users.findOne({ email: "demo.advisor1@guc.edu.eg" }),
  ]);

  const missingAccounts = [
    ["demo.student1@student.guc.edu.eg", normalStudent],
    ["demo.student2@student.guc.edu.eg", advisingStudent],
    ["demo.advisor1@guc.edu.eg", advisor],
  ].filter(([, account]) => !account).map(([email]) => email);
  if (missingAccounts.length) {
    throw new Error(`Create the development accounts first. Missing: ${missingAccounts.join(", ")}`);
  }

  let term = await database.collection("terms").findOne({ academicYear, season });
  const preview = {
    mode: apply ? "apply" : "preview",
    fixtureTag,
    term: term ? { id: String(term._id), academicYear, season } : { academicYear, season, willCreate: true },
    accounts: [
      { email: normalStudent.email, studentId: normalStudent.studentId, targetRole: "normalStudent", studyGroup: 71 },
      { email: advisingStudent.email, studentId: advisingStudent.studentId, targetRole: "advisingStudent", studyGroup: null },
      { email: advisor.email, targetRole: "advisor" },
    ],
    courses: courseDefinitions.map(({ code, title }) => ({ code, title })),
    currentGroup: 71,
    eligibleDestinationGroup: 72,
  };

  if (!apply) {
    console.log(JSON.stringify(preview, null, 2));
  } else {
    const session = await mongoose.startSession();
    const now = new Date();
    try {
      await session.withTransaction(async () => {
        if (!term) {
          const result = await database.collection("terms").insertOne({
            academicYear,
            season,
            termStart: new Date("2026-09-20T00:00:00.000Z"),
            termEnd: new Date("2027-01-31T23:59:59.999Z"),
            teachingStart: new Date("2026-09-27T00:00:00.000Z"),
            teachingEnd: new Date("2027-01-10T23:59:59.999Z"),
            advisingDeadline: new Date("2026-10-31T23:59:59.999Z"),
            swapDeadline: new Date("2026-11-07T23:59:59.999Z"),
            fixtureTag,
            createdAt: now,
            updatedAt: now,
          }, { session });
          term = { _id: result.insertedId, academicYear, season };
        }

        const courseIds = new Map();
        for (const definition of courseDefinitions) {
          const creditHours = definition.lectureHours + definition.tutorialHours + definition.labHours;
          const result = await database.collection("courses").findOneAndUpdate(
            { code: definition.code },
            {
              $set: {
                ...definition,
                totalHours: creditHours,
                creditHours,
                courseType: "core",
                faculty: "MET",
                placements: [{ major: "CS", semester: 10 }],
                prerequisites: [],
                offeringSeasons: [season],
                fixtureTag,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true, returnDocument: "after", session },
          );
          courseIds.set(definition.code, result._id);
        }

        for (const definition of courseDefinitions) {
          await database.collection("course_offerings").updateOne(
            { term: term._id, courseCode: definition.code },
            {
              $set: {
                academicYear,
                season,
                courseId: courseIds.get(definition.code),
                isPublished: true,
                instructors: ["Dr. Schedule Demo"],
                eligibleCohorts: [{ major: "CS", semester: 10 }],
                slots: offeringSlots(definition.code),
                fixtureTag,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true, session },
          );
        }

        for (const [studyGroup, slots] of [[71, groupOneSlots], [72, groupTwoSlots]]) {
          await database.collection("schedule_templates").updateOne(
            { term: term._id, major: "CS", semester: 10, studyGroup },
            {
              $set: {
                academicYear,
                season,
                faculty: "MET",
                isPublished: true,
                slots,
                fixtureTag,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true, session },
          );
        }

        await users.updateOne({ _id: advisor._id }, {
          $set: { role: "advisor", accountStatus: "active", inAdvisingSystem: true, updatedAt: now },
        }, { session });

        const studentUpdates = [
          [normalStudent, "normalStudent", null],
          [advisingStudent, "advisingStudent", advisor._id],
        ];
        for (const [student, role, assignedAdvisorId] of studentUpdates) {
          const userSet = {
              role,
              accountStatus: "active",
              faculty: "MET",
              major: "CS",
              currentSemester: 10,
              academicStanding: "good",
              gpa: 3.4,
              assignedAdvisorId,
              advisorRevision: 1,
              advisorHistory: assignedAdvisorId
                ? [{ advisorId: assignedAdvisorId, assignedAt: now, unassignedAt: null }]
                : [],
              workflowStatus: role === "normalStudent" ? "scheduleAssigned" : "processed",
              blockingStep: null,
              workflowUpdatedAt: now,
              advisingReason: role === "advisingStudent" ? "transfer" : null,
              academicRecord: {
                completedHours: 144,
                completed: [],
                current: courseDefinitions.map((course) => course.code),
                remaining: [],
                failed: [],
                unattended: [],
              },
              fixtureTag,
              updatedAt: now,
          };
          if (role === "normalStudent") userSet.studyGroup = 71;
          await users.updateOne(
            { _id: student._id },
            role === "normalStudent"
              ? { $set: userSet }
              : { $set: userSet, $unset: { studyGroup: "" } },
            { session },
          );

          await database.collection("schedules").updateOne(
            { studentId: student.studentId, term: term._id },
            {
              $set: {
                academicYear,
                season,
                studentType: role,
                studyGroup: role === "normalStudent" ? 71 : null,
                status: "processed",
                version: 1,
                reopenReason: null,
                totalCreditHours: 12,
                hasBachelorProject: false,
                validationStatus: { isValid: true, issues: [] },
                assignedSlots: groupOneSlots,
                fixtureTag,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true, session },
          );
        }
      });
    } finally {
      await session.endSession();
    }

    const [savedCourses, savedOfferings, savedTemplates, savedSchedules] = await Promise.all([
      database.collection("courses").find({ fixtureTag }).sort({ code: 1 }).toArray(),
      database.collection("course_offerings").find({ fixtureTag, term: term._id }).sort({ courseCode: 1 }).toArray(),
      database.collection("schedule_templates").find({ fixtureTag, term: term._id }).sort({ studyGroup: 1 }).toArray(),
      database.collection("schedules").find({ fixtureTag, term: term._id }).sort({ studentId: 1 }).toArray(),
    ]);

    const expectedCodes = courseDefinitions.map((course) => course.code).sort().join("|");
    const destinationCodes = [...new Set(savedTemplates.find((item) => item.studyGroup === 72)?.slots.map((slot) => slot.courseCode) ?? [])].sort().join("|");
    const verification = {
      ...preview,
      term: { id: String(term._id), academicYear, season },
      insertedOrUpdated: {
        courses: savedCourses.length,
        offerings: savedOfferings.length,
        templates: savedTemplates.length,
        schedules: savedSchedules.length,
      },
      checks: {
        completeCatalogue: savedCourses.length === 3 && savedCourses.every((course) => course.creditHours === 4),
        publishedOfferings: savedOfferings.length === 3 && savedOfferings.every((offering) => offering.isPublished && offering.slots.length >= 4),
        completeWeeklySchedules: savedSchedules.length === 2 && savedSchedules.every((schedule) => schedule.status === "processed" && schedule.assignedSlots.length === 7 && schedule.totalCreditHours === 12),
        eligibleGroupHasSameCourses: destinationCodes === expectedCodes,
      },
    };
    if (Object.values(verification.checks).some((value) => !value)) {
      throw new Error(`Fixture verification failed: ${JSON.stringify(verification.checks)}`);
    }
    console.log(JSON.stringify(verification, null, 2));
  }
} finally {
  await mongoose.disconnect();
}
