import { TRANSCRIPT_SEASONS } from "@/constants";
import type {
  CompletedCourse,
  CompletedCourseAttempt,
  CourseCatalogueRecord,
  EnrichedCourse,
  MandatoryCourseCandidate,
  RemainingCourse,
  TranscriptSeasonGroups,
} from "@/types/academicHistory.types";

export function buildCourseMap(
  courses: CourseCatalogueRecord[]
): Map<string, CourseCatalogueRecord> {
  return new Map(courses.map((course) => [course.code, course]));
}

function fallbackCourse(code: string): CourseCatalogueRecord {
  return {
    code,
    title: "Catalogue information unavailable",
    creditHours: null,
    prerequisites: [],
    offeringSeasons: [],
  };
}

export function enrichCourse(
  code: string,
  courseMap: Map<string, CourseCatalogueRecord>
): EnrichedCourse {
  const course = courseMap.get(code) ?? fallbackCourse(code);
  return {
    code,
    title: course.title,
    creditHours: course.creditHours,
  };
}

export function enrichRemainingCourse(
  code: string,
  courseMap: Map<string, CourseCatalogueRecord>
): RemainingCourse {
  const course = courseMap.get(code) ?? fallbackCourse(code);
  return {
    ...enrichCourse(code, courseMap),
    prerequisites: course.prerequisites,
    offeringSeasons: course.offeringSeasons,
  };
}

export function enrichCompletedCourse(
  attempt: CompletedCourseAttempt,
  courseMap: Map<string, CourseCatalogueRecord>
): CompletedCourse {
  // Copy fields explicitly: attempts may be Mongoose subdocuments, and spreading
  // one leaks its parent user document (including the password hash).
  return {
    ...enrichCourse(attempt.code, courseMap),
    grade: attempt.grade,
    academicYear: attempt.academicYear,
    season: attempt.season,
  };
}

export function groupTranscriptBySeason(
  attempts: CompletedCourseAttempt[],
  academicYear: string,
  courseMap: Map<string, CourseCatalogueRecord>
): TranscriptSeasonGroups {
  const groups = Object.fromEntries(
    TRANSCRIPT_SEASONS.map((season) => [season, []])
  ) as unknown as TranscriptSeasonGroups;

  for (const attempt of attempts) {
    if (attempt.academicYear === academicYear) {
      groups[attempt.season].push(enrichCompletedCourse(attempt, courseMap));
    }
  }

  return groups;
}

export function buildMandatoryCandidates(
  failed: string[],
  unattended: string[],
  approvedRemovalCodes: string[],
  courseMap: Map<string, CourseCatalogueRecord>
): MandatoryCourseCandidate[] {
  const approved = new Set(approvedRemovalCodes);
  const reasons = new Map<string, Set<"failed" | "unattended">>();

  for (const code of failed) {
    if (!approved.has(code)) {
      const current = reasons.get(code) ?? new Set();
      current.add("failed");
      reasons.set(code, current);
    }
  }

  for (const code of unattended) {
    if (!approved.has(code)) {
      const current = reasons.get(code) ?? new Set();
      current.add("unattended");
      reasons.set(code, current);
    }
  }

  return [...reasons.entries()]
    .map(([code, courseReasons]) => ({
      ...enrichRemainingCourse(code, courseMap),
      reasons: [...courseReasons],
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** GUC grade points: lower is better (0.7 best, 5.0 fail). */
export const GUC_GRADE_POINTS: Record<string, number> = {
  "A+": 0.7, A: 1.0, "A-": 1.3,
  "B+": 1.7, B: 2.0, "B-": 2.3,
  "C+": 2.7, C: 3.0, "C-": 3.3,
  "D+": 3.7, D: 4.0,
  F: 5.0, FA: 5.0,
};

export function gradePoints(grade: string): number | null {
  const key = grade.trim().toUpperCase();
  if (key in GUC_GRADE_POINTS) return GUC_GRADE_POINTS[key];
  const numeric = Number(key);
  return Number.isFinite(numeric) && numeric >= 0.7 && numeric <= 5 ? numeric : null;
}

export interface CalculatedGpa {
  gpa: number;
  /** Credit hours that counted toward the GPA. */
  hours: number;
  /** Distinct courses that counted (latest attempt each). */
  courses: number;
}

/**
 * Credit-hour weighted GPA over completed attempts. A repeated course counts once,
 * using its latest attempt. Attempts with an unknown grade or no catalogue credit
 * hours are skipped. Returns null when nothing can be counted.
 */
export function calculateCumulativeGpa(
  attempts: CompletedCourseAttempt[],
  courseMap: Map<string, CourseCatalogueRecord>
): CalculatedGpa | null {
  const order = (attempt: CompletedCourseAttempt) =>
    Number(attempt.academicYear.slice(0, 4)) * 10 + TRANSCRIPT_SEASONS.indexOf(attempt.season);
  const latest = new Map<string, CompletedCourseAttempt>();
  for (const attempt of attempts) {
    const previous = latest.get(attempt.code);
    if (!previous || order(attempt) >= order(previous)) latest.set(attempt.code, attempt);
  }
  let weighted = 0;
  let hours = 0;
  let courses = 0;
  for (const attempt of latest.values()) {
    const points = gradePoints(attempt.grade);
    const credit = courseMap.get(attempt.code)?.creditHours;
    if (points === null || typeof credit !== "number" || credit <= 0) continue;
    weighted += points * credit;
    hours += credit;
    courses += 1;
  }
  return hours > 0 ? { gpa: Math.round((weighted / hours) * 100) / 100, hours, courses } : null;
}
