import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePreferences,
  generateCandidateSchedules,
} from "../src/utils/autoScheduleSolver.utils";
import type { RankedPreference } from "../src/types/academicHistory.types";
import type { SolverCourseInput } from "../src/types/autoSchedule.types";

function makeCourse(overrides: Partial<SolverCourseInput> & { courseCode: string }): SolverCourseInput {
  return {
    courseCode: overrides.courseCode,
    courseName: overrides.courseName ?? `Course ${overrides.courseCode}`,
    creditHours: overrides.creditHours ?? 4,
    isMandatory: overrides.isMandatory ?? false,
    isAlreadySelected: overrides.isAlreadySelected ?? false,
    earliestPlacementSemester: overrides.earliestPlacementSemester ?? 7,
    slots: overrides.slots ?? [],
  };
}

test("generateCandidateSchedules produces up to 3 clash-free candidates ranked by Preference Match %", () => {
  const courses: SolverCourseInput[] = [
    makeCourse({
      courseCode: "CSEN 701",
      isMandatory: true,
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "C1", remainingCapacity: 10 },
        { slotId: "L2", type: "lecture", groupNumber: 2, day: "Monday", startTime: "10:00", endTime: "11:30", room: "C2", remainingCapacity: 10 },
        { slotId: "T1", type: "tutorial", groupNumber: 1, day: "Sunday", startTime: "08:15", endTime: "09:45", room: "C3", remainingCapacity: 10 },
        { slotId: "T2", type: "tutorial", groupNumber: 2, day: "Monday", startTime: "12:00", endTime: "13:30", room: "C4", remainingCapacity: 10 },
      ],
    }),
    makeCourse({
      courseCode: "CSEN 703",
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "D1", remainingCapacity: 10 },
        { slotId: "L2", type: "lecture", groupNumber: 2, day: "Tuesday", startTime: "10:00", endTime: "11:30", room: "D2", remainingCapacity: 10 },
      ],
    }),
  ];

  const prefs: RankedPreference[] = [
    { kind: "dayOff", value: "Saturday", priority: 1 },
    { kind: "avoidTimeRange", value: { startTime: "08:00", endTime: "09:50" }, priority: 2 },
    { kind: "preferGroup", value: { courseCode: "CSEN 701", groupNumber: 2 }, priority: 3 },
  ];

  const result = generateCandidateSchedules({
    courses,
    rankedPreferences: prefs,
    maxAllowedHours: 24,
    fillRemainingHours: true,
    maxCandidates: 3,
  });

  assert.equal(result.warnings.length, 0);
  assert.ok(result.candidates.length >= 2 && result.candidates.length <= 3);

  const best = result.candidates[0];
  assert.equal(best.rank, 1);
  assert.equal(best.preferenceMatchPercent, 100);
  assert.equal(best.satisfiedCount, 3);
  assert.equal(best.applicableCount, 3);
  assert.ok(best.daysOff.includes("Saturday"));

  // Verify ranking is monotonically non-increasing by preferenceMatchPercent
  for (let i = 1; i < result.candidates.length; i++) {
    assert.ok(
      (result.candidates[i - 1].preferenceMatchPercent ?? 0) >=
        (result.candidates[i].preferenceMatchPercent ?? 0),
    );
  }
});

test("generateCandidateSchedules skips 0-capacity slots unless already held by the student", () => {
  const course = makeCourse({
    courseCode: "MATH 501",
    isMandatory: true,
    slots: [
      { slotId: "L-FULL", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "R1", remainingCapacity: 0 },
    ],
  });

  // Without held key: cannot schedule
  const withoutHeld = generateCandidateSchedules({
    courses: [course],
    rankedPreferences: [],
    maxAllowedHours: 24,
    fillRemainingHours: true,
  });
  assert.equal(withoutHeld.candidates.length, 0);
  assert.ok(withoutHeld.warnings.some((w) => w.includes("MATH 501")));

  // With held key: allowed because student already holds this seat
  const withHeld = generateCandidateSchedules({
    courses: [course],
    rankedPreferences: [],
    maxAllowedHours: 24,
    fillRemainingHours: true,
    studentHeldSlotKeys: new Set(["MATH 501:L-FULL"]),
  });
  assert.equal(withHeld.candidates.length, 1);
  assert.equal(withHeld.candidates[0].slots[0].slotId, "L-FULL");
  assert.equal(withHeld.candidates[0].preferenceMatchPercent, null);
});

test("generateCandidateSchedules enforces maxAllowedHours and prioritizes mandatory courses", () => {
  const courses: SolverCourseInput[] = [
    makeCourse({
      courseCode: "MAND 101",
      creditHours: 6,
      isMandatory: true,
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "A1", remainingCapacity: 5 },
      ],
    }),
    makeCourse({
      courseCode: "OPT 201",
      creditHours: 4,
      earliestPlacementSemester: 5,
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Sunday", startTime: "10:00", endTime: "11:30", room: "A2", remainingCapacity: 5 },
      ],
    }),
    makeCourse({
      courseCode: "OPT 301",
      creditHours: 4,
      earliestPlacementSemester: 8,
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Monday", startTime: "12:00", endTime: "13:30", room: "A3", remainingCapacity: 5 },
      ],
    }),
  ];

  const result = generateCandidateSchedules({
    courses,
    rankedPreferences: [],
    maxAllowedHours: 10,
    fillRemainingHours: true,
  });

  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.candidates[0].courseCodes, ["MAND 101", "OPT 201"]);
  assert.equal(result.candidates[0].totalCreditHours, 10);
});

test("generateCandidateSchedules falls back to clash-free subset when optional courses unavoidably clash", () => {
  const courses: SolverCourseInput[] = [
    makeCourse({
      courseCode: "MAND 101",
      isMandatory: true,
      slots: [
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "A1", remainingCapacity: 5 },
      ],
    }),
    makeCourse({
      courseCode: "OPT 201",
      slots: [
        // Exact same time as MAND 101 -> unavoidable clash
        { slotId: "L1", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:15", endTime: "09:45", room: "A2", remainingCapacity: 5 },
      ],
    }),
  ];

  const result = generateCandidateSchedules({
    courses,
    rankedPreferences: [],
    maxAllowedHours: 24,
    fillRemainingHours: true,
  });

  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.candidates[0].courseCodes, ["MAND 101"]);
  assert.ok(result.warnings.some((w) => w.includes("OPT 201")));
});

test("evaluatePreferences handles all 6 preference kinds and marks non-scheduled course preferGroup as N/A", () => {
  const slots = [
    {
      courseCode: "CSEN 701",
      courseName: "Embedded",
      slotId: "L1",
      type: "lecture" as const,
      groupNumber: 2,
      day: "Monday" as const,
      startTime: "10:00",
      endTime: "11:30",
      room: "C1",
    },
    {
      courseCode: "CSEN 701",
      courseName: "Embedded",
      slotId: "T1",
      type: "tutorial" as const,
      groupNumber: 2,
      day: "Tuesday" as const,
      startTime: "12:00",
      endTime: "13:30",
      room: "C2",
    },
  ];

  const prefs: RankedPreference[] = [
    { kind: "dayOff", value: "Thursday", priority: 1 },
    { kind: "avoidDay", value: "Saturday", priority: 2 },
    { kind: "preferDay", value: "Monday", priority: 3 },
    { kind: "avoidTimeRange", value: { startTime: "08:00", endTime: "09:45" }, priority: 4 },
    { kind: "preferTimeRange", value: { startTime: "09:45", endTime: "15:30" }, priority: 5 },
    { kind: "preferGroup", value: { groupNumber: 2 }, priority: 6 },
    { kind: "preferGroup", value: { courseCode: "NONEXISTENT 999", groupNumber: 1 }, priority: 7 },
  ];

  const evaluation = evaluatePreferences(slots, prefs);
  assert.equal(evaluation.preferenceMatchPercent, 100);
  assert.equal(evaluation.satisfiedCount, 6);
  assert.equal(evaluation.applicableCount, 6);
  assert.equal(evaluation.breakdown[6].status, "notApplicable");
});
