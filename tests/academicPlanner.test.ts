import assert from "node:assert/strict";
import test from "node:test";
import type { IUserDocument } from "@/models/User";
import type { CourseCatalogueItem } from "@/types/course.types";
import { AcademicPlannerAuthorizationError, AcademicPlannerService } from "@/services/academicPlanner.service";
import { buildRoadmap, gpaBasisCourses, projectGpa } from "@/utils/academicPlanner.utils";
import { saveGpaScenarioSchema } from "@/validators/academicPlanner.validator";

const course = (
  code: string, semester: number, prerequisites: string[] = [], creditHours = 4,
): CourseCatalogueItem => ({
  id: code, code, title: code, lectureHours: 2, tutorialHours: 2, labHours: 0,
  totalHours: creditHours, creditHours, courseType: "core", faculty: "MET",
  placements: [{ major: "CS", semester }], offeringSeasons: ["Winter", "Spring"], prerequisites,
});

const catalogue = [
  course("CSEN 102", 1, [], 6),
  course("CSEN 202", 2, ["CSEN 102"], 6),
  course("CSEN 301", 3, ["CSEN 202"], 6),
  course("CSEN 401", 4, ["CSEN 301"], 4),
  course("CSEN 501", 5, ["CSEN 401"], 4),
];

const record = {
  completedHours: 12,
  completed: [
    { code: "CSEN 102", grade: "B", academicYear: "2024/2025", season: "Winter" as const },
    { code: "CSEN 202", grade: "F", academicYear: "2025/2026", season: "Winter" as const },
  ],
  current: ["CSEN 301"],
  remaining: ["CSEN 202", "CSEN 401", "CSEN 501"],
  failed: ["CSEN 202"],
  unattended: [],
};

test("builds graph edges and distinguishes completed, current, mandatory and blocked courses", () => {
  const graph = buildRoadmap({ courses: catalogue, major: "CS", record });
  assert.deepEqual(graph.edges, [
    { from: "CSEN 102", to: "CSEN 202" },
    { from: "CSEN 202", to: "CSEN 301" },
    { from: "CSEN 301", to: "CSEN 401" },
    { from: "CSEN 401", to: "CSEN 501" },
  ]);
  assert.equal(graph.nodes.find((node) => node.code === "CSEN 102")?.status, "completed");
  assert.equal(graph.nodes.find((node) => node.code === "CSEN 202")?.status, "failedMandatory");
  assert.equal(graph.nodes.find((node) => node.code === "CSEN 301")?.status, "current");
  assert.equal(graph.nodes.find((node) => node.code === "CSEN 401")?.status, "blocked");
});

test("marks a course eligible only when every prerequisite is passed", () => {
  const graph = buildRoadmap({
    courses: catalogue,
    major: "CS",
    record: { ...record, current: [], failed: [], completed: [
      record.completed[0],
      { code: "CSEN 202", grade: "C", academicYear: "2025/2026", season: "Spring" },
    ] },
  });
  assert.equal(graph.nodes.find((node) => node.code === "CSEN 301")?.status, "eligible");
});

test("projects inverted-scale GPA, replaces a repeated course and applies the probation allowance", () => {
  const basis = gpaBasisCourses([
    { code: "CSEN 102", grade: "A", academicYear: "2024/2025", season: "Winter" },
    { code: "CSEN 202", grade: "F", academicYear: "2025/2026", season: "Winter" },
  ], catalogue);
  const projection = projectGpa({
    basisCourses: basis,
    hypotheticalGrades: [
      { courseCode: "CSEN 202", grade: "D" },
      { courseCode: "CSEN 301", grade: "FA" },
    ],
    currentCourses: [
      { code: "CSEN 202", creditHours: 6 },
      { code: "CSEN 301", creditHours: 6 },
    ],
    nextSemester: 5,
  });
  assert.equal(projection.projectedGpa, 3.33);
  assert.equal(projection.projectedStanding, "goodStanding");
  assert.equal(projection.nextTermAllowance, 30);

  const probation = projectGpa({
    basisCourses: [], hypotheticalGrades: [{ courseCode: "CSEN 301", grade: "D+" }],
    currentCourses: [{ code: "CSEN 301", creditHours: 6 }], nextSemester: 7,
  });
  assert.equal(probation.projectedGpa, 3.7);
  assert.equal(probation.projectedStanding, "probation");
  assert.equal(probation.standardNextTermAllowance, 28);
  assert.equal(probation.nextTermAllowance, 21);
});

test("validates one distinct hypothetical grade per course", () => {
  assert.equal(saveGpaScenarioSchema.safeParse({
    name: "Best case", hypotheticalGrades: [{ courseCode: "CSEN 301", grade: "A" }],
  }).success, true);
  assert.equal(saveGpaScenarioSchema.safeParse({
    name: "Duplicate", hypotheticalGrades: [
      { courseCode: "CSEN 301", grade: "A" }, { courseCode: "CSEN 301", grade: "B" },
    ],
  }).success, false);
});

test("prevents one student from opening another student's planner", async () => {
  const actor = { _id: "6701a2b3c4d5e6f7a8b9c001", role: "normalStudent", accountStatus: "active", studentId: "64-10001" } as unknown as IUserDocument;
  const target = { ...actor, _id: "6701a2b3c4d5e6f7a8b9c002", studentId: "64-10002" } as unknown as IUserDocument;
  const service = new AcademicPlannerService(
    { findByStudentId: async () => target } as never, {} as never, {} as never,
  );
  await assert.rejects(service.roadmap("64-10002", actor), AcademicPlannerAuthorizationError);
});

