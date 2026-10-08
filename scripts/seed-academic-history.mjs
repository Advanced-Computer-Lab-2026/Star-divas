import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error("MONGODB_URI is required to seed academic-history data");
}
if (process.env.ACADEMIC_SEED_CONFIRM !== "academic-history") {
  throw new Error(
    "Set ACADEMIC_SEED_CONFIRM=academic-history to confirm the target database may be updated"
  );
}

const ids = {
  term: new mongoose.Types.ObjectId("6701a2b3c4d5e6f7a8b9c0d1"),
  pastTerm: new mongoose.Types.ObjectId("6701a2b3c4d5e6f7a8b9c0d2"),
  advisor: new mongoose.Types.ObjectId("6701a2b3c4d5e6f7a8b9c101"),
  coordinator: new mongoose.Types.ObjectId("6701a2b3c4d5e6f7a8b9c102"),
  administrator: new mongoose.Types.ObjectId("6701a2b3c4d5e6f7a8b9c103"),
};

const courses = [
  ["CSEN 401", "Computer Programming Lab", 4, ["CSEN 202", "CSEN 301"], ["Winter"]],
  ["CSEN 501", "Data Base I", 4, [], ["Winter", "Summer"]],
  ["MATH 501", "Mathematics V (Discrete Math)", 4, [], ["Spring"]],
  ["CSEN 601", "Computer System Architecture", 4, ["CSIS 402"], ["Winter", "Spring"]],
  ["CSEN 602", "Operating Systems", 4, ["CSEN 301"], ["Spring"]],
  ["CSEN 603", "Software Engineering", 4, [], ["Spring"]],
  ["CSEN 701", "Embedded System Architecture", 4, [], ["Winter"]],
  ["CSEN 702", "Microprocessors", 4, ["CSEN 601"], ["Spring"]],
  ["CSEN 703", "Analysis and Design of Algorithms", 4, [], ["Winter"]],
  ["CSEN 704", "Advanced Computer Lab", 4, [], ["Winter", "Spring"]],
  ["CSEN 901", "Artificial Intelligence", 4, ["CSEN 301"], ["Winter", "Spring"]],
  ["HUMA 1001", "Project Management", 2, [], ["Winter", "Spring"]],
];

const completed = [
  { code: "CSEN 401", grade: "B", academicYear: "2024/2025", season: "Winter" },
  { code: "CSEN 501", grade: "C+", academicYear: "2024/2025", season: "Summer" },
  { code: "MATH 501", grade: "F", academicYear: "2024/2025", season: "secondMakeup" },
  { code: "CSEN 601", grade: "F", academicYear: "2025/2026", season: "firstMakeup" },
  { code: "CSEN 602", grade: "A-", academicYear: "2025/2026", season: "Spring" },
  { code: "CSEN 603", grade: "B+", academicYear: "2025/2026", season: "Spring" },
  { code: "CSEN 701", grade: "B", academicYear: "2025/2026", season: "Winter" },
];

await mongoose.connect(uri);
const database = mongoose.connection.db;
if (!database) throw new Error("MongoDB connection did not expose a database");

await database.collection("terms").bulkWrite([
  {
    updateOne: {
      filter: { _id: ids.term },
      update: {
        $set: {
          academicYear: "2026/2027",
          season: "Winter",
          termStart: new Date("2026-09-13T00:00:00.000Z"),
          termEnd: new Date("2027-01-21T00:00:00.000Z"),
          teachingStart: new Date("2026-09-20T00:00:00.000Z"),
          teachingEnd: new Date("2027-01-07T00:00:00.000Z"),
          advisingDeadline: new Date("2026-10-15T21:59:00.000Z"),
          swapDeadline: new Date("2026-10-20T21:59:00.000Z"),
        },
      },
      upsert: true,
    },
  },
  {
    updateOne: {
      filter: { _id: ids.pastTerm },
      update: {
        $set: {
          academicYear: "2025/2026",
          season: "Spring",
          termStart: new Date("2026-02-01T00:00:00.000Z"),
          termEnd: new Date("2026-06-30T00:00:00.000Z"),
          teachingStart: new Date("2026-02-08T00:00:00.000Z"),
          teachingEnd: new Date("2026-06-15T00:00:00.000Z"),
          advisingDeadline: new Date("2026-01-25T21:59:00.000Z"),
          swapDeadline: new Date("2026-02-10T21:59:00.000Z"),
        },
      },
      upsert: true,
    },
  },
]);

await database.collection("courses").bulkWrite(
  courses.map(([code, title, creditHours, prerequisites, offeringSeasons]) => ({
    updateOne: {
      filter: { code },
      update: {
        $set: {
          code,
          title,
          creditHours,
          prerequisites,
          offeringSeasons,
          lectureHours: 2,
          tutorialHours: 2,
          labHours: 0,
          totalHours: 4,
          courseType: code.toString().startsWith("HUMA") ? "huma" : "core",
          faculty: "MET",
          placements: [
            { major: "CS", semester: 7 },
            { major: "DMET", semester: 7 },
          ],
        },
      },
      upsert: true,
    },
  }))
);

const staff = [
  {
    _id: ids.advisor,
    fullName: "Dr. Salma El Sherif",
    email: "salma.elsherif@guc.edu.eg",
    role: "advisor",
    inAdvisingSystem: true,
  },
  {
    _id: ids.coordinator,
    fullName: "Dr. Omar Adel",
    email: "omar.adel@guc.edu.eg",
    role: "coordinator",
  },
  {
    _id: ids.administrator,
    fullName: "System Administrator",
    email: "admin@guc.edu.eg",
    role: "administrator",
  },
];

await database.collection("users").bulkWrite(
  staff.map((person) => {
    const { _id, ...fields } = person;
    return {
      updateOne: {
        filter: { email: person.email },
        update: {
          $set: {
            ...fields,
            accountStatus: "active",
          },
          // Never overwrite a password set by npm run seed:auth or a reset.
          $setOnInsert: {
            _id,
            passwordHash: "$demo$replace-when-authentication-is-integrated",
          },
        },
        upsert: true,
      },
    };
  })
);

const advisor = await database
  .collection("users")
  .findOne({ email: "salma.elsherif@guc.edu.eg" });
const coordinator = await database
  .collection("users")
  .findOne({ email: "omar.adel@guc.edu.eg" });
if (!advisor || !coordinator) {
  throw new Error("Seeded staff records could not be loaded");
}

const students = Array.from({ length: 10 }, (_, index) => {
  const studentNumber = String(12345 + index);
  const studentId = `64-${studentNumber}`;
  const richDemo = index === 0;
  return {
    fullName: richDemo ? "Mariam Hassan" : `Academic Demo Student ${index + 1}`,
    email: richDemo
      ? "mariam.hassan@student.guc.edu.eg"
      : `academic.demo${index + 1}@student.guc.edu.eg`,
    passwordHash: "$demo$replace-when-authentication-is-integrated",
    role: "advisingStudent",
    accountStatus: index === 9 ? "inactive" : "active",
    studentId,
    faculty: "MET",
    major: index % 2 === 0 ? "CS" : "DMET",
    currentSemester: 7,
    studyGroup: index + 1,
    academicStanding: index % 3 === 0 ? "probation" : "good",
    gpa: 2.74 + index * 0.08,
    assignedAdvisorId: advisor._id,
    advisingReason: index % 3 === 0 ? "probation" : "unattendedCourses",
    academicRecord: {
      completedHours: richDemo ? 112 : 80 + index * 4,
      completed: richDemo ? completed : completed.slice(0, 3 + (index % 3)),
      current: ["CSEN 704", "CSEN 703"],
      remaining: ["CSEN 702", "CSEN 901", "HUMA 1001"],
      failed: richDemo || index === 1 ? ["CSEN 601"] : [],
      unattended: richDemo || index === 2 ? ["MATH 501"] : [],
    },
    preferences: richDemo
      ? {
          term: ids.term,
          ranked: [
            { kind: "dayOff", value: "Thursday", priority: 1 },
            {
              kind: "preferTimeRange",
              value: { startTime: "08:15", endTime: "13:30" },
              priority: 2,
            },
            { kind: "avoidDay", value: "Saturday", priority: 3 },
            {
              kind: "preferGroup",
              value: { courseCode: "CSEN 704", groupNumber: 2 },
              priority: 4,
            },
          ],
          note: "Please keep one afternoon free for my internship.",
          updatedAt: new Date("2026-10-05T13:40:00.000Z"),
        }
      : { term: ids.term, ranked: [], note: "", updatedAt: null },
  };
});

await database.collection("users").bulkWrite(
  students.map((student) => ({
    updateOne: {
      filter: { studentId: student.studentId },
      update: {
        $set: Object.fromEntries(
          Object.entries(student).filter(([key]) => key !== "passwordHash")
        ),
        // Never overwrite a password set by npm run seed:auth or a reset.
        $setOnInsert: { passwordHash: student.passwordHash },
      },
      upsert: true,
    },
  }))
);

const removedCourse = await database
  .collection("courses")
  .findOne({ code: "CSEN 601" });
if (!removedCourse) throw new Error("Seeded CSEN 601 course could not be loaded");

await database.collection("mandatory_course_removal_requests").updateOne(
  {
    studentId: "64-12346",
    term: ids.term,
    courseCode: "CSEN 601",
  },
  {
    $set: {
      studentId: "64-12346",
      advisorId: advisor._id,
      academicYear: "2026/2027",
      term: ids.term,
      season: "Winter",
      courseId: removedCourse._id,
      courseCode: "CSEN 601",
      reason: "secondMakeup",
      explanation: "Approved demo removal",
      status: "approved",
      coordinatorNote: "Approved for the academic-history demo",
      resolvedBy: coordinator._id,
      submittedAt: new Date("2026-10-01T10:00:00.000Z"),
      resolvedAt: new Date("2026-10-02T10:00:00.000Z"),
    },
  },
  { upsert: true }
);

console.log(
  "Academic-history seed complete: 10 advising students, staff, terms, courses, transcripts, preferences, and a mandatory removal."
);
await mongoose.disconnect();
