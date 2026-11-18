import dns from "node:dns";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { User } from "@/models/User";
import { isEnglishCourse, placementForMajor } from "@/utils/advisingRules.utils";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

if (process.env.RULES_FIXTURE_CONFIRM !== "advising-rules") {
  throw new Error("Set RULES_FIXTURE_CONFIRM=advising-rules before adding these fixture students");
}

const demoPassword = "Password1";

async function main() {
await connectToDatabase();

const advisor = await User.findOne({ email: "advisor@guc.edu.eg", role: "advisor" }).exec();
if (!advisor) throw new Error("advisor@guc.edu.eg must already exist");

const courses = await Course.find()
  .select("code title courseType placements")
  .lean()
  .exec();
const earlyCodes = courses
  .filter((course) => {
    const placement = placementForMajor(
      { ...course, creditHours: null, lectureHours: 0, tutorialHours: 0, labHours: 0, prerequisites: [], offeringSeasons: [] },
      "CS"
    );
    return placement !== null && placement.semester >= 1 && placement.semester <= 6;
  })
  .map((course) => course.code);
const englishCodes = courses.filter((course) => isEnglishCourse(course)).map((course) => course.code);

if (!earlyCodes.includes("MATH 501")) {
  throw new Error("MATH 501 is not a CS semester 1–6 course, so the fixture would not be eligible");
}
for (const code of englishCodes) {
  if (!earlyCodes.includes(code)) {
    throw new Error(`${code} is English but not in the semester 1–6 set`);
  }
}

const completedAttempt = (code: string) => ({
  code,
  grade: "B",
  academicYear: "2025/2026",
  season: "Spring" as const,
});

const passwordHash = await bcrypt.hash(demoPassword, 10);
const assignedAt = new Date("2026-09-01T00:00:00.000Z");

const fixtures = [
  {
    studentId: "64-77001",
    fullName: "Nour Eligible",
    email: "nour.eligible@student.guc.edu.eg",
    currentSemester: 7,
    gpa: 2.1,
    academicStanding: "good" as const,
    advisingReason: "transfer" as const,
    completedHours: 120,
    failed: ["MATH 501"],
    unattended: [] as string[],
    completed: earlyCodes.filter((code) => code !== "MATH 501").map(completedAttempt),
  },
  {
    studentId: "64-77002",
    fullName: "Youssef Deferral",
    email: "youssef.deferral@student.guc.edu.eg",
    currentSemester: 8,
    gpa: 2.4,
    academicStanding: "good" as const,
    advisingReason: "transfer" as const,
    completedHours: 162,
    failed: ["CSEN 701", "CSEN 702"],
    unattended: [] as string[],
    completed: earlyCodes.map(completedAttempt),
  },
];

for (const fixture of fixtures) {
  await User.updateOne(
    { studentId: fixture.studentId },
    {
      $set: {
        fullName: fixture.fullName,
        email: fixture.email,
        passwordHash,
        role: "advisingStudent",
        accountStatus: "active",
        faculty: "MET",
        major: "CS",
        currentSemester: fixture.currentSemester,
        gpa: fixture.gpa,
        academicStanding: fixture.academicStanding,
        advisingReason: fixture.advisingReason,
        assignedAdvisorId: advisor._id,
        advisorHistory: [{ advisorId: advisor._id, assignedAt, unassignedAt: null }],
        workflowStatus: "notStarted",
        blockingStep: null,
        academicRecord: {
          completedHours: fixture.completedHours,
          completed: fixture.completed,
          current: [],
          remaining: [],
          failed: fixture.failed,
          unattended: fixture.unattended,
        },
        inAdvisingSystem: false,
        advisorRevision: 1,
        walletBalance: 0,
        resetOtp: null,
      },
      $setOnInsert: { studentId: fixture.studentId },
    },
    { upsert: true, runValidators: true }
  ).exec();
  console.log(`${fixture.studentId} ${fixture.fullName}: ${fixture.failed.join(", ") || "no failed courses"}`);
}

console.log(`English courses treated as required: ${englishCodes.join(", ")}`);
console.log(`Semester 1–6 CS courses: ${earlyCodes.length}`);
process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
