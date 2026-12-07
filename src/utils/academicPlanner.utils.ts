import type { CourseCatalogueItem } from "@/types/course.types";
import type { AcademicRecord, CompletedCourseAttempt } from "@/types/academicHistory.types";
import type {
  GpaBasisCourse, GpaProjection, RoadmapEdge, RoadmapNode, SimulatorGrade,
} from "@/types/academicPlanner.types";
import { gradePoints } from "@/utils/academicHistory.utils";
import { PROBATION_GPA, standardCreditAllowance } from "@/utils/advisingRules.utils";
import { TRANSCRIPT_SEASONS } from "@/constants";

const FAILING_GRADES = new Set(["F", "FA", "FAIL", "FAILED", "ABS", "W", "I"]);

function latestAttempts(attempts: CompletedCourseAttempt[]): Map<string, CompletedCourseAttempt> {
  const order = (attempt: CompletedCourseAttempt) =>
    Number(attempt.academicYear.slice(0, 4)) * 10 + TRANSCRIPT_SEASONS.indexOf(attempt.season);
  const latest = new Map<string, CompletedCourseAttempt>();
  for (const attempt of attempts) {
    const previous = latest.get(attempt.code);
    if (!previous || order(attempt) >= order(previous)) latest.set(attempt.code, attempt);
  }
  return latest;
}

export function gpaBasisCourses(
  attempts: CompletedCourseAttempt[],
  courses: Array<Pick<CourseCatalogueItem, "code" | "creditHours">>,
): GpaBasisCourse[] {
  const creditByCode = new Map(courses.map((course) => [course.code, course.creditHours]));
  return [...latestAttempts(attempts).values()].flatMap((attempt) => {
    const points = gradePoints(attempt.grade);
    const creditHours = creditByCode.get(attempt.code);
    return points !== null && typeof creditHours === "number" && creditHours > 0
      ? [{ code: attempt.code, creditHours, points }]
      : [];
  });
}

export function projectGpa(input: {
  basisCourses: GpaBasisCourse[];
  hypotheticalGrades: Array<{ courseCode: string; grade: SimulatorGrade }>;
  currentCourses: Array<{ code: string; creditHours: number }>;
  nextSemester: number;
}): GpaProjection {
  const hypothetical = new Map(input.hypotheticalGrades.map((row) => [row.courseCode, row.grade]));
  const replacing = new Set(hypothetical.keys());
  let weighted = 0;
  let countedHours = 0;
  for (const row of input.basisCourses) {
    if (replacing.has(row.code)) continue;
    weighted += row.points * row.creditHours;
    countedHours += row.creditHours;
  }
  for (const course of input.currentCourses) {
    const grade = hypothetical.get(course.code);
    if (!grade) continue;
    const points = gradePoints(grade);
    if (points === null) continue;
    weighted += points * course.creditHours;
    countedHours += course.creditHours;
  }
  const projectedGpa = countedHours > 0 ? Math.round((weighted / countedHours) * 100) / 100 : 5;
  const projectedStanding = projectedGpa >= PROBATION_GPA ? "probation" : "goodStanding";
  const standardNextTermAllowance = standardCreditAllowance(input.nextSemester) ?? 24;
  const nextTermAllowance = projectedStanding === "probation"
    ? Math.ceil(standardNextTermAllowance * 0.75)
    : standardNextTermAllowance;
  return { projectedGpa, projectedStanding, nextTermAllowance, standardNextTermAllowance, countedHours };
}

export function buildRoadmap(input: {
  courses: CourseCatalogueItem[];
  major: string;
  record: AcademicRecord;
}): { nodes: RoadmapNode[]; edges: RoadmapEdge[] } {
  const recorded = new Set([
    ...input.record.completed.map((attempt) => attempt.code), ...input.record.current,
    ...input.record.remaining, ...input.record.failed, ...input.record.unattended,
  ]);
  const included = new Set(input.courses.filter((course) =>
    (course.placements.some((placement) => placement.major === input.major)
      && !/^(DEMO|GPLN)\s/i.test(course.code)) || recorded.has(course.code)).map((course) => course.code));
  const byCode = new Map(input.courses.map((course) => [course.code, course]));
  // Include the full prerequisite closure, even when a prerequisite belongs to another major.
  const includePrerequisites = (code: string) => {
    for (const prerequisite of byCode.get(code)?.prerequisites ?? []) {
      if (prerequisite === "X" || included.has(prerequisite) || !byCode.has(prerequisite)) continue;
      included.add(prerequisite);
      includePrerequisites(prerequisite);
    }
  };
  for (const code of included) includePrerequisites(code);
  const applicable = input.courses.filter((course) => included.has(course.code));
  const applicableCodes = new Set(applicable.map((course) => course.code));
  const latest = latestAttempts(input.record.completed);
  const completed = new Set([...latest.values()].filter((attempt) => {
    const grade = attempt.grade.trim().toUpperCase();
    const points = gradePoints(grade);
    return !FAILING_GRADES.has(grade) && ((points !== null && points <= 4) || grade === "PASS" || grade === "P");
  }).map((attempt) => attempt.code));
  const current = new Set(input.record.current);
  const failed = new Set([...input.record.failed, ...input.record.unattended]);
  for (const attempt of latest.values()) {
    const points = gradePoints(attempt.grade);
    if (FAILING_GRADES.has(attempt.grade.trim().toUpperCase()) || (points !== null && points > 4)) failed.add(attempt.code);
  }
  const unlocks = new Map<string, string[]>();
  const edges: RoadmapEdge[] = [];
  for (const course of applicable) {
    for (const prerequisite of course.prerequisites.filter((code) => applicableCodes.has(code))) {
      edges.push({ from: prerequisite, to: course.code });
      unlocks.set(prerequisite, [...(unlocks.get(prerequisite) ?? []), course.code]);
    }
  }
  const nodes = applicable.map((course): RoadmapNode => {
    const placement = course.placements.find((row) => row.major === input.major) ?? course.placements[0];
    const prerequisites = course.prerequisites.filter((code) => code !== "X");
    const status = completed.has(course.code) ? "completed"
      : current.has(course.code) ? "current"
        : failed.has(course.code) ? "failedMandatory"
          : prerequisites.every((code) => completed.has(code)) ? "eligible" : "blocked";
    return {
      code: course.code,
      title: course.title,
      creditHours: course.creditHours,
      semester: placement?.semester ?? 1,
      status,
      grade: latest.get(course.code)?.grade ?? null,
      prerequisites,
      unlocks: (unlocks.get(course.code) ?? []).sort(),
    };
  }).sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));
  return { nodes, edges };
}

