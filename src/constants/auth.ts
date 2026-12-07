// src/constants/auth.ts
import { USER_ROLES, type UserRole } from "./users";

/**
 * Authentication, password-reset, and role-routing constants.
 * @see docs/DATABASE.md Section: users
 */

export const LOGIN_PATH = "/login";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const AUTH_PATHS = [LOGIN_PATH, FORGOT_PASSWORD_PATH] as const;

/** Where each role lands after logging in. */
export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  normalStudent: "/student/schedule",
  advisingStudent: "/student/schedule",
  advisor: "/advisor/students",
  coordinator: "/coordinator/students",
  administrator: "/admin/students",
};

/** Page prefixes and the roles allowed to open them. */
export const PROTECTED_PATH_ROLES: ReadonlyArray<{
  prefix: string;
  roles: readonly UserRole[];
}> = [
  { prefix: "/profile", roles: USER_ROLES },
  { prefix: "/notifications", roles: USER_ROLES },
  { prefix: "/admin", roles: ["administrator"] },
  // Administrators use their own /admin/students directory.
  { prefix: "/coordinator", roles: ["coordinator"] },
  { prefix: "/advisor", roles: ["advisor"] },
  { prefix: "/advising", roles: ["advisor", "coordinator"] },
  { prefix: "/student/swaps", roles: ["normalStudent"] },
  { prefix: "/student/wallet", roles: ["advisingStudent"] },
  { prefix: "/student/payments", roles: ["advisingStudent"] },
  { prefix: "/student/extra-hours", roles: ["advisingStudent"] },
  { prefix: "/student/financial-reversals", roles: ["advisingStudent"] },
  { prefix: "/student/slot-changes", roles: ["advisingStudent"] },
  { prefix: "/student/graduation-plan", roles: ["advisingStudent"] },
  { prefix: "/student/exit-exams", roles: ["advisingStudent"] },
  { prefix: "/student/advising", roles: ["advisingStudent"] },
  { prefix: "/student", roles: ["normalStudent", "advisingStudent"] },
  { prefix: "/students", roles: ["advisor", "coordinator", "administrator"] },
];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  normalStudent: "Normal student",
  advisingStudent: "Advising student",
  advisor: "Advisor",
  coordinator: "Coordinator",
  administrator: "Administrator",
};

export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt ignores everything after 72 bytes. */
export const PASSWORD_MAX_LENGTH = 72;

export const RESET_OTP_LENGTH = 6;
export const RESET_OTP_TTL_MINUTES = 10;
export const RESET_OTP_MAX_ATTEMPTS = 5;
export const RESET_OTP_RESEND_COOLDOWN_SECONDS = 60;
