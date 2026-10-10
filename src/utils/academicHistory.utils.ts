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
