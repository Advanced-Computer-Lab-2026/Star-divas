// Requirements 123–126: schedule activity history.

/** Requirement 123 covers schedule processing and reopening actions. */
export const SCHEDULE_HISTORY_ACTIONS = ["processSchedule", "reopenSchedule"] as const;
export type ScheduleHistoryAction = (typeof SCHEDULE_HISTORY_ACTIONS)[number];

export const SCHEDULE_HISTORY_ACTION_LABELS: Record<ScheduleHistoryAction, string> = {
  processSchedule: "Processed",
  reopenSchedule: "Reopened",
};

export const SCHEDULE_HISTORY_ROLES = ["coordinator", "administrator"] as const;

export const SCHEDULE_HISTORY_PAGE_SIZE = 25;

/** Upper bound for one export so a request cannot build an unbounded file. */
export const SCHEDULE_HISTORY_EXPORT_LIMIT = 10_000;
