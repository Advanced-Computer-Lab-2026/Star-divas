import type { NotificationCategory } from "./notifications";

export const COORDINATOR_NOTIFICATION_EVENTS = [
  "graduationPlanSubmitted", "exitExamRequested", "mandatoryRemovalRequested",
  "extraHoursRequested", "financialReversalRequested",
] as const;

export const COORDINATOR_NOTIFICATION_CONTENT = {
  graduationPlanSubmitted: { title: "Graduation plan submitted", subject: "graduation plan", entityType: "graduation_plan", category: "academic" },
  exitExamRequested: { title: "Exit-exam request needs review", subject: "exit-exam request", entityType: "exit_exam_request", category: "academic" },
  mandatoryRemovalRequested: { title: "Mandatory-course removal needs review", subject: "mandatory-course removal request", entityType: "mandatory_course_removal_request", category: "academic" },
  extraHoursRequested: { title: "Extra-hours request needs review", subject: "extra-hours request", entityType: "extra_hours_request", category: "academic" },
  financialReversalRequested: { title: "Financial-reversal request needs review", subject: "financial-reversal request", entityType: "financial_reversal_request", category: "financial" },
} as const satisfies Record<typeof COORDINATOR_NOTIFICATION_EVENTS[number], {
  title: string; subject: string; entityType: string; category: NotificationCategory;
}>;
