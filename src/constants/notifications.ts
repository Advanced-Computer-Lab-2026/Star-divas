// src/constants/notifications.ts

/**
 * In-app notification categories and alert event types.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const NOTIFICATION_CATEGORIES = [
  "schedule",
  "swap",
  "financial",
  "academic",
  "system",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Visible notification pages check for cross-account updates without a reload. */
export const NOTIFICATION_REFRESH_INTERVAL_MS = 10_000;

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  schedule: "Schedule",
  swap: "Group swaps",
  financial: "Payments and wallet",
  academic: "Academic",
  system: "University updates",
};

export const NOTIFICATION_TYPES = [
  "swapUpdate",
  "slotChangeDecision",
  "scheduleReady",
  "scheduleProcessed",
  "scheduleReopened",
  "extraHoursDecision",
  "paymentConfirmed",
  "graduationPlanDecision",
  "exitExamDecision",
  "deadlineReminder",
  "probationWarning",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
