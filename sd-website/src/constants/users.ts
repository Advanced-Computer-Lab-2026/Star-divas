// sd-website/src/constants/users.ts

/**
 * Standard user, account, and academic demographic constants.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const USER_ROLES = [
  "normalStudent",
  "advisingStudent",
  "advisor",
  "coordinator",
  "administrator",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ACCOUNT_STATUSES = ["active", "inactive"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACADEMIC_STANDINGS = ["good", "probation"] as const;
export type AcademicStanding = (typeof ACADEMIC_STANDINGS)[number];

export const ADVISING_REASONS = [
  "probation",
  "moreThanTwoFailed",
  "unattendedCourses",
  "undeclaredMajor",
  "transfer",
] as const;
export type AdvisingReason = (typeof ADVISING_REASONS)[number];

export const FACULTIES = ["MET"] as const;
export type Faculty = (typeof FACULTIES)[number];

export const MAJORS = ["CS", "DMET"] as const;
export type Major = (typeof MAJORS)[number];

export const FORMAT_PATTERNS = {
  STUDENT_ID: /^\d{2}-\d{4,5}$/,
  STUDENT_EMAIL: /^[a-z0-9.]+@student\.guc\.edu\.eg$/,
  STAFF_EMAIL: /^[a-z0-9.]+@guc\.edu\.eg$/,
  ACADEMIC_YEAR: /^\d{4}\/\d{4}$/,
} as const;
