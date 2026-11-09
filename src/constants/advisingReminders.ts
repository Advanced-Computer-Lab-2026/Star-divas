// Requirement 121: reminders before the advising deadline.

/** Days before the deadline when a reminder is sent; each stage is sent once per recipient and term. */
export const ADVISING_REMINDER_STAGE_DAYS = [7, 3, 1] as const;
export type AdvisingReminderStage = (typeof ADVISING_REMINDER_STAGE_DAYS)[number];

/** How often the running server checks for due reminders. */
export const ADVISING_REMINDER_INTERVAL_MS = 60 * 60 * 1000;

/** First check shortly after the server starts, once it is ready for requests. */
export const ADVISING_REMINDER_START_DELAY_MS = 30 * 1000;

/** Failed reminder emails are retried on later checks up to this many attempts. */
export const ADVISING_REMINDER_MAX_EMAIL_ATTEMPTS = 3;

export const ADVISING_REMINDER_EMAIL_STATUSES = ["disabled", "pending", "sent", "failed"] as const;
export type AdvisingReminderEmailStatus = (typeof ADVISING_REMINDER_EMAIL_STATUSES)[number];

/** A schedule is open until it is processed; students without a schedule have not started. */
export const OPEN_SCHEDULE_LABELS: Record<string, string> = {
  notStarted: "Not started",
  draft: "Draft",
  readyForStudentReview: "Ready for student review",
  reopened: "Reopened",
};
