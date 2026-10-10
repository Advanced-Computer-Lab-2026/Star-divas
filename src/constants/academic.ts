// src/constants/academic.ts

/**
 * Academic terms, course classifications, timetable slots, and days.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const TERM_SEASONS = ["Winter", "Spring", "Summer"] as const;
export type TermSeason = (typeof TERM_SEASONS)[number];

/** Seasons a catalogue course can be offered in; summer runs as two rounds. */
export const COURSE_OFFERING_SEASONS = [
  "Winter",
  "Spring",
  "SummerRound1",
  "SummerRound2",
] as const;
export type CourseOfferingSeason = (typeof COURSE_OFFERING_SEASONS)[number];

export const COURSE_OFFERING_SEASON_LABELS: Record<CourseOfferingSeason, string> = {
  Winter: "Winter",
  Spring: "Spring",
  SummerRound1: "Summer round 1",
  SummerRound2: "Summer round 2",
};

/** Courses saved before summer was split into rounds may still store `Summer`. */
export const LEGACY_COURSE_OFFERING_SEASON = "Summer" as const;
export const STORED_COURSE_OFFERING_SEASONS = [
  ...COURSE_OFFERING_SEASONS,
  LEGACY_COURSE_OFFERING_SEASON,
] as const;
export type StoredCourseOfferingSeason =
  (typeof STORED_COURSE_OFFERING_SEASONS)[number];

export const LEGACY_COURSE_OFFERING_SEASON_LABEL = "Summer (both rounds)";

/** Expands a legacy `Summer` entry into both summer rounds, keeping canonical order. */
export function normalizeCourseOfferingSeasons(
  seasons: readonly string[]
): CourseOfferingSeason[] {
  const selected = new Set<string>();
  for (const season of seasons) {
    if (season === LEGACY_COURSE_OFFERING_SEASON) {
      selected.add("SummerRound1");
      selected.add("SummerRound2");
    } else {
      selected.add(season);
    }
  }
  return COURSE_OFFERING_SEASONS.filter((season) => selected.has(season));
}

export function formatCourseOfferingSeason(season: StoredCourseOfferingSeason): string {
  return season === LEGACY_COURSE_OFFERING_SEASON
    ? LEGACY_COURSE_OFFERING_SEASON_LABEL
    : COURSE_OFFERING_SEASON_LABELS[season];
}

export const TRANSCRIPT_SEASONS = [
  "Winter",
  "Spring",
  "Summer",
  "firstMakeup",
  "secondMakeup",
] as const;
export type TranscriptSeason = (typeof TRANSCRIPT_SEASONS)[number];

export const COURSE_TYPES = ["core", "elective", "huma"] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const SLOT_TYPES = ["lecture", "tutorial", "lab"] as const;
export type SlotType = (typeof SLOT_TYPES)[number];

export const TIMETABLE_DAYS = [
  "Saturday",
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
] as const;
export type TimetableDay = (typeof TIMETABLE_DAYS)[number];
