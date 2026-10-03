// sd-website/src/constants/notifications.ts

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
