// Requirement 116: third-party calendar sync.

export const CALENDAR_PROVIDERS = ["google"] as const;
export type CalendarProvider = (typeof CALENDAR_PROVIDERS)[number];

/** Every synced event is created in the university's own timezone. */
export const UNIVERSITY_TIME_ZONE = "Africa/Cairo";

/** Only students can sync their own processed schedule. */
export const CALENDAR_SYNC_ROLES = ["normalStudent", "advisingStudent"] as const;

/** Smallest Google scope that can create and delete the student's events. */
export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

/** Short-lived cookie that protects the OAuth redirect from forged callbacks. */
export const CALENDAR_OAUTH_STATE_COOKIE = "guc_calendar_oauth_state";
