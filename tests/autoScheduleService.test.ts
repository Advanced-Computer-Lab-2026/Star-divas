import test from "node:test";
import assert from "node:assert/strict";
import {
  AutoScheduleAuthorizationError,
  AutoScheduleConflictError,
  AutoScheduleDeadlineError,
  AutoScheduleService,
  AutoScheduleValidationError,
} from "../src/services/autoSchedule.service";
import type { AutoScheduleRepository } from "../src/repositories/autoSchedule.repository";
import type { AdvisingScheduleBuilderService } from "../src/services/advisingScheduleBuilder.service";
import type { AdvisingScheduleBuilderSnapshot } from "../src/types/advisingScheduleBuilder.types";
import type { IUserDocument } from "../src/models/User";

function makeActor(role: "advisor" | "coordinator" | "advisingStudent" | "admin"): IUserDocument {
  return {
    _id: { toString: () => "65f000000000000000000001" },
    role,
    accountStatus: "active",
    inAdvisingSystem: true,
    fullName: "Test Actor",
    email: "actor@guc.edu.eg",
  } as unknown as IUserDocument;
}

function makeSnapshot(overrides: Partial<AdvisingScheduleBuilderSnapshot> = {}): AdvisingScheduleBuilderSnapshot {
  return {
    student: {
      studentId: "99-96007",
      fullName: "Demo Student",
      major: "CS",
      currentSemester: 8,
      academicStanding: "goodStanding",
    },
    term: {
      id: "6b0d32a49318b0a347f99e78",
      academicYear: "2027/2028",
      season: "Winter",
      advisingDeadline: "2099-12-31",
    },
    schedule: null,
    eligibleCourses: [
      { code: "CSEN 703", title: "Analysis", creditHours: 4 },
    ],
    extraHoursCourses: [],
    mandatoryCourseCodes: ["CSEN 701"],
    hours: {
      selected: 0,
      allowed: 24,
      extra: 0,
      remaining: 24,
      probation: false,
      graduatingWithinOneYear: true,
      maximumTotal: 24,
    },
    ...overrides,
  };
}

function makeDeps(snapshot: AdvisingScheduleBuilderSnapshot) {
  let commitCalls = 0;

  const builderService = {
    getSnapshot: async () => snapshot,
  } as unknown as AdvisingScheduleBuilderService;

  const repo = {
    findStudentPreferences: async () => ({
      termId: snapshot.term.id,
      ranked: [{ kind: "dayOff", value: "Thursday", priority: 1 }],
    }),
    findCoursesMetadata: async () => [
      { code: "CSEN 701", title: "Embedded", creditHours: 5, placements: [{ major: "CS", semester: 7 }] },
      { code: "CSEN 703", title: "Analysis", creditHours: 4, placements: [{ major: "CS", semester: 7 }] },
    ],
    findPublishedOfferingsWithSlots: async () => [
      {
        courseCode: "CSEN 701",
        isPublished: true,
        slots: [
          { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "R1", remainingCapacity: 10 },
          { slotId: "T1", type: "tutorial", groupNumber: 1, day: "Sunday", startTime: "10:00", endTime: "11:30", room: "R2", remainingCapacity: 10 },
        ],
      },
      {
        courseCode: "CSEN 703",
        isPublished: true,
        slots: [
          { slotId: "L1", type: "lecture", groupNumber: 1, day: "Monday", startTime: "10:00", endTime: "11:30", room: "R3", remainingCapacity: 10 },
        ],
      },
    ],
    commitAutoApply: async (input: { courseCodes: string[]; newSlots: unknown[] }) => {
      commitCalls += 1;
      return {
        scheduleId: "65f000000000000000000099",
        version: 1,
        status: "draft" as const,
        totalCreditHours: 9,
        selectedCourses: input.courseCodes,
        assignedSlotsCount: input.newSlots.length,
        autoScheduleSummary: {
          appliedAt: new Date().toISOString(),
          appliedBy: "65f000000000000000000001",
          candidateRank: 1,
          preferenceMatchPercent: 100,
          satisfiedCount: 1,
          applicableCount: 1,
        },
      };
    },
  } as unknown as AutoScheduleRepository;

  return { repo, builderService, getCommitCalls: () => commitCalls };
}

test("autoGenerate rejects students and admins with AuthorizationError", async () => {
  const { repo, builderService } = makeDeps(makeSnapshot());
  const service = new AutoScheduleService(repo, builderService);

  await assert.rejects(
    () => service.autoGenerate("99-96007", { termId: "6b0d32a49318b0a347f99e78" }, makeActor("advisingStudent")),
    AutoScheduleAuthorizationError,
  );
  await assert.rejects(
    () => service.autoGenerate("99-96007", { termId: "6b0d32a49318b0a347f99e78" }, makeActor("admin")),
    AutoScheduleAuthorizationError,
  );
});

test("autoGenerate returns ranked candidates without mutating the database", async () => {
  const { repo, builderService, getCommitCalls } = makeDeps(makeSnapshot());
  const service = new AutoScheduleService(repo, builderService);

  const response = await service.autoGenerate(
    "99-96007",
    { termId: "6b0d32a49318b0a347f99e78", fillRemainingHours: true },
    makeActor("advisor"),
  );

  assert.equal(getCommitCalls(), 0);
  assert.equal(response.hasPreferences, true);
  assert.equal(response.candidates.length, 1);
  assert.equal(response.candidates[0].preferenceMatchPercent, 100);
  assert.deepEqual(response.candidates[0].courseCodes, ["CSEN 701", "CSEN 703"]);
});

test("autoGenerate rejects when advising deadline has passed or schedule is locked", async () => {
  const pastDeps = makeDeps(
    makeSnapshot({
      term: {
        id: "6b0d32a49318b0a347f99e78",
        academicYear: "2020/2021",
        season: "Winter",
        advisingDeadline: "2020-01-01",
      },
    }),
  );
  const pastService = new AutoScheduleService(pastDeps.repo, pastDeps.builderService);
  await assert.rejects(
    () => pastService.autoGenerate("99-96007", { termId: "6b0d32a49318b0a347f99e78" }, makeActor("advisor")),
    AutoScheduleDeadlineError,
  );

  const lockedDeps = makeDeps(
    makeSnapshot({
      schedule: {
        id: "sched-1",
        status: "processed",
        version: 2,
        selectedCourses: ["CSEN 701"],
        selectedCourseDetails: [{ code: "CSEN 701", title: "Embedded", creditHours: 5 }],
        assignedSlots: [],
      },
    }),
  );
  const lockedService = new AutoScheduleService(lockedDeps.repo, lockedDeps.builderService);
  await assert.rejects(
    () => lockedService.autoGenerate("99-96007", { termId: "6b0d32a49318b0a347f99e78" }, makeActor("coordinator")),
    AutoScheduleConflictError,
  );
});

test("autoApply validates missing components and commits valid candidates atomically", async () => {
  const { repo, builderService, getCommitCalls } = makeDeps(makeSnapshot());
  const service = new AutoScheduleService(repo, builderService);

  // Missing tutorial slot for CSEN 701 -> ValidationError
  await assert.rejects(
    () =>
      service.autoApply(
        "99-96007",
        {
          termId: "6b0d32a49318b0a347f99e78",
          courseCodes: ["CSEN 701"],
          assignedSlots: [{ courseCode: "CSEN 701", slotId: "L1" }],
        },
        makeActor("advisor"),
      ),
    AutoScheduleValidationError,
  );
  assert.equal(getCommitCalls(), 0);

  // Complete clash-free candidate -> commits once
  const applied = await service.autoApply(
    "99-96007",
    {
      termId: "6b0d32a49318b0a347f99e78",
      courseCodes: ["CSEN 701", "CSEN 703"],
      assignedSlots: [
        { courseCode: "CSEN 701", slotId: "L1" },
        { courseCode: "CSEN 701", slotId: "T1" },
        { courseCode: "CSEN 703", slotId: "L1" },
      ],
      candidateRank: 1,
      preferenceMatchPercent: 100,
      satisfiedCount: 1,
      applicableCount: 1,
    },
    makeActor("advisor"),
  );

  assert.equal(getCommitCalls(), 1);
  assert.equal(applied.status, "draft");
  assert.equal(applied.assignedSlotsCount, 3);
});
