import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import {
  AdvisingScheduleBuilderService,
  AdvisingScheduleBuilderConflictError,
} from "@/services/advisingScheduleBuilder.service";
import type { AdvisingScheduleBuilderRepository } from "@/repositories/advisingScheduleBuilder.repository";
import {
  calculateDraftHours,
  isGraduatingWithinOneYear,
  isProbationaryStudent,
  standardCreditHourAllowance,
} from "@/utils/advisingScheduleBuilder.utils";
import type { IUserDocument } from "@/models/User";

const termId = new Types.ObjectId();
const advisor = {
  _id: new Types.ObjectId(),
  role: "advisor",
  accountStatus: "active",
  inAdvisingSystem: true,
} as IUserDocument;

function createFixture(options: {
  selectedCourses?: string[];
  failed?: string[];
  academicStanding?: "good" | "probation";
  gpa?: number;
  semester?: number;
} = {}) {
  const student = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    fullName: "Test Student",
    role: "advisingStudent",
    accountStatus: "active",
    major: "CS",
    currentSemester: options.semester ?? 7,
    academicStanding: options.academicStanding ?? "good",
    advisingReason: "moreThanTwoFailed",
    gpa: options.gpa ?? 3.2,
    academicRecord: {
      completedHours: 90,
      completed: [{ code: "MATH 201", grade: "B", academicYear: "2024/2025", season: "Winter" }],
      current: [],
      remaining: ["CSEN 704", "MATH 301", "CSEN 701"],
      failed: options.failed ?? [],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const term = {
    _id: termId,
    academicYear: "2026/2027",
    season: "Winter",
    advisingDeadline: new Date("2099-11-15"),
  };
  let schedule: Record<string, unknown> | null = options.selectedCourses ? {
    _id: new Types.ObjectId(),
    status: "draft",
    version: 1,
    selectedCourses: options.selectedCourses,
    assignedSlots: [],
  } : null;
  const added: string[] = [];
  let saves = 0;
  const courses = [
    { code: "MATH 201", title: "Calculus", creditHours: 3, prerequisites: [], placements: [{ major: "CS", semester: 1 }], offeringSeasons: ["Winter"] },
    { code: "CSEN 704", title: "Operating Systems", creditHours: options.selectedCourses?.includes("CSEN 704") ? 28 : 4, prerequisites: ["MATH 201"], placements: [{ major: "CS", semester: 6 }], offeringSeasons: ["Winter"] },
    { code: "MATH 301", title: "Numerical Methods", creditHours: 3, prerequisites: ["MATH 201"], placements: [{ major: "CS", semester: 6 }], offeringSeasons: ["Winter"] },
    { code: "CSEN 701", title: "Computer Architecture", creditHours: 3, prerequisites: ["NOT COMPLETED"], placements: [{ major: "CS", semester: 6 }], offeringSeasons: ["Winter"] },
  ];
  const repo = {
    findStudent: async () => student,
    findTerm: async () => term,
    findSchedule: async () => schedule && ({
      ...schedule,
      _id: schedule._id,
      assignedSlots: (schedule.assignedSlots as Array<{courseCode:string;slotId:string}> | undefined) ?? [],
    }),
    findCourses: async (codes: string[]) => courses.filter((course) => codes.includes(course.code)),
    findPublishedOfferings: async () => [
      { courseCode: "CSEN 704", eligibleCohorts: [{ major: "CS", semester: 7 }] },
      { courseCode: "MATH 301", eligibleCohorts: [{ major: "CS", semester: 7 }] },
      { courseCode: "CSEN 701", eligibleCohorts: [{ major: "CS", semester: 7 }] },
    ],
    findApprovedRemovalCodes: async () => [],
    findAppliedExtraHours: async () => 2,
    ensureDraft: async () => {
      if (!schedule) schedule = { _id: new Types.ObjectId(), status: "draft", version: 1, selectedCourses: [], assignedSlots: [] };
      return schedule as never;
    },
    addCourse: async ({ courseCode }: { courseCode: string }) => {
      added.push(courseCode);
      if (!schedule) return null;
      schedule = { ...schedule, selectedCourses: [...(schedule.selectedCourses as string[]), courseCode] };
      return schedule as never;
    },
    removeCourse: async () => null,
    saveDraft: async () => { saves += 1; return schedule as never; },
  } as unknown as AdvisingScheduleBuilderRepository;
  return { student, repo, added, getSchedule: () => schedule, getSaves: () => saves };
}

test("credit-hour allowance follows semester and probation rules, and remaining never goes below zero", () => {
  assert.equal(standardCreditHourAllowance(4, false), 34);
  assert.equal(standardCreditHourAllowance(5, false), 30);
  assert.equal(standardCreditHourAllowance(7, false), 28);
  assert.equal(standardCreditHourAllowance(8, false), 24);
  assert.equal(standardCreditHourAllowance(7, true), 21);
  assert.equal(isProbationaryStudent({ gpa: 3.7 }), true);
  assert.equal(isGraduatingWithinOneYear(9), true);
  assert.equal(isGraduatingWithinOneYear(10), true);
  assert.equal(isGraduatingWithinOneYear(11), false);
  assert.equal(calculateDraftHours(22, 28, 2).remaining, 8);
  assert.equal(calculateDraftHours(34, 28, 2).remaining, 0);
});

test("Requirements 62 and 71 create a draft and add only term-eligible courses within the available hours", async () => {
  const fixture = createFixture();
  const service = new AdvisingScheduleBuilderService(fixture.repo);
  const input = { studentId: "64-10001", termId: termId.toString() };
  const created = await service.createDraft(input, advisor);
  assert.equal(created.schedule?.status, "draft");
  assert.deepEqual(created.eligibleCourses.map((course) => course.code), ["CSEN 704", "MATH 301"]);
  const afterAdd = await service.addCourse({ ...input, courseCode: "CSEN 704" }, advisor);
  assert.deepEqual(fixture.added, ["CSEN 704"]);
  assert.deepEqual(afterAdd.schedule?.selectedCourses, ["CSEN 704"]);
  assert.equal(afterAdd.hours.selected, 4);
});

test("Requirement 71 rejects unmet prerequisites and courses beyond the hour limit", async () => {
  const prerequisiteFixture = createFixture();
  const service = new AdvisingScheduleBuilderService(prerequisiteFixture.repo);
  await service.createDraft({ studentId: "64-10001", termId: termId.toString() }, advisor);
  await assert.rejects(
    service.addCourse({ studentId: "64-10001", termId: termId.toString(), courseCode: "CSEN 701" }, advisor),
    AdvisingScheduleBuilderConflictError,
  );

  const capped = createFixture({ selectedCourses: ["CSEN 704"] });
  const cappedService = new AdvisingScheduleBuilderService(capped.repo);
  const snapshot = await cappedService.getSnapshot({ studentId: "64-10001", termId: termId.toString() }, advisor);
  assert.equal(snapshot.hours.maximumTotal, 30);
  assert.equal(snapshot.hours.selected, 28);
  await assert.rejects(
    cappedService.addCourse({ studentId: "64-10001", termId: termId.toString(), courseCode: "MATH 301" }, advisor),
    AdvisingScheduleBuilderConflictError,
  );
  assert.equal(capped.added.length, 0);
});

test("Requirements 72 and 74 protect mandatory courses and save an incomplete draft", async () => {
  const fixture = createFixture({ selectedCourses: ["CSEN 704"], failed: ["CSEN 704"] });
  const service = new AdvisingScheduleBuilderService(fixture.repo);
  await assert.rejects(
    service.removeCourse({ studentId: "64-10001", termId: termId.toString(), courseCode: "CSEN 704" }, advisor),
    AdvisingScheduleBuilderConflictError,
  );
  const saved = await service.saveDraft({ studentId: "64-10001", termId: termId.toString() }, advisor);
  assert.equal(fixture.getSaves(), 1);
  assert.equal(saved.schedule?.selectedCourses[0], "CSEN 704");
});
