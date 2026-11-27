// src/constants/academicStanding.ts

/** Requirement 118: standing is recorded for regular semesters only; summers are not semesters. */
export const STANDING_RECORD_SEASONS = ["Winter", "Spring"] as const;
export type StandingRecordSeason = (typeof STANDING_RECORD_SEASONS)[number];

export const PROBATION_WARNING_EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "notConfigured"] as const;
export type ProbationWarningEmailStatus = (typeof PROBATION_WARNING_EMAIL_STATUSES)[number];

/** Coordinators record standing; Advisors and Administrators can read it. */
export const STANDING_WRITE_ROLES = ["coordinator"] as const;
export const STANDING_READ_ROLES = ["advisor", "coordinator", "administrator"] as const;
