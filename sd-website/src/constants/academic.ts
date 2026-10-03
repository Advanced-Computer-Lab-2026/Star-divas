// sd-website/src/constants/academic.ts

/**
 * Academic terms, course classifications, timetable slots, and days.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const TERM_SEASONS = ["Winter", "Spring", "Summer"] as const;
export type TermSeason = (typeof TERM_SEASONS)[number];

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
