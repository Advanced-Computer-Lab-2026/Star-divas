// sd-website/src/constants/workflows.ts

/**
 * Workflow lifecycles, schedule statuses, request states, and auditing actions.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const WORKFLOW_STATUSES_NORMAL = [
  "scheduleAssigned",
  "swapRequestOpen",
  "swapCompleted",
  "swapWithdrawn",
  "swapExpired",
] as const;
export type WorkflowStatusNormal = (typeof WORKFLOW_STATUSES_NORMAL)[number];

export const WORKFLOW_STATUSES_ADVISING = [
  "notStarted",
  "draft",
  "readyForStudentReview",
  "changeRequestPending",
  "pendingApproval",
  "awaitingPaymentChoice",
  "deferredToNextInstallment",
  "readyToProcess",
  "processed",
  "reopened",
] as const;
export type WorkflowStatusAdvising = (typeof WORKFLOW_STATUSES_ADVISING)[number];

export const SCHEDULE_STATUSES = [
  "draft",
  "readyForStudentReview",
  "processed",
  "reopened",
] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const SCHEDULE_ACTIVITY_ACTIONS = [
  "processSchedule",
  "reopenSchedule",
  "readyForReview",
  "assignAdvisor",
  "removeAdvisor",
] as const;
export type ScheduleActivityAction = (typeof SCHEDULE_ACTIVITY_ACTIONS)[number];

export const SWAP_REQUEST_STATUSES = [
  "open",
  "completed",
  "withdrawn",
  "expired",
] as const;
export type SwapRequestStatus = (typeof SWAP_REQUEST_STATUSES)[number];

export const SLOT_CHANGE_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export type SlotChangeRequestStatus = (typeof SLOT_CHANGE_REQUEST_STATUSES)[number];

export const MANDATORY_REMOVAL_REASONS = [
  "firstMakeup",
  "secondMakeup",
  "completed157Hours",
  "restrictedCoursePair",
] as const;
export type MandatoryRemovalReason = (typeof MANDATORY_REMOVAL_REASONS)[number];

export const REQUEST_DECISION_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type RequestDecisionStatus = (typeof REQUEST_DECISION_STATUSES)[number];

export const GRADUATION_PLAN_STATUSES = [
  "privateDraft",
  "submitted",
  "accepted",
  "rejected",
] as const;
export type GraduationPlanStatus = (typeof GRADUATION_PLAN_STATUSES)[number];
