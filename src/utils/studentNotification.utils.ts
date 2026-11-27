import type { NotificationCategory, UserRole } from "@/constants";
import type { NotificationPublishInput } from "@/types/notification.types";

/** Persisted domain IDs/versions identify events; never use delivery time as a key. */
export const STUDENT_NOTIFICATION_EVENTS = {
  swapOpen: ["Group swap opened", "Your group swap request is open.", "swap", "/student/schedule", "schedule_swap_request"],
  swapCompleted: ["Group swap completed", "Your group-based schedule swap is complete. Review your updated schedule.", "swap", "/student/schedule", "schedule_swap_request"],
  slotApproved: ["Slot change approved", "Your slot-change request was approved. Review your updated schedule.", "schedule", "/student/schedule", "slot_change_request"],
  slotRejected: ["Slot change rejected", "Your slot-change request was rejected. Open your schedule to review the decision.", "schedule", "/student/schedule", "slot_change_request"],
  scheduleReady: ["Schedule ready for review", "Your advising schedule is ready for your review.", "schedule", "/student/schedule", "schedule"],
  scheduleProcessed: ["Schedule processed", "Your advising schedule has been processed.", "schedule", "/student/schedule", "schedule"],
  scheduleReopened: ["Schedule reopened", "Your advising schedule has been reopened. Review its current status with your advisor.", "schedule", "/student/schedule", "schedule"],
  extraHoursApproved: ["Extra hours approved", "Your extra-hours request was approved. Review the charges and choose how to settle them.", "academic", "/student/extra-hours", "extra_hours_request"],
  extraHoursRejected: ["Extra hours rejected", "Your extra-hours request was rejected. Review the decision history.", "academic", "/student/extra-hours/history", "extra_hours_request"],
  paymentPaid: ["Payment confirmed", "Your extra-hours payment was confirmed. Your payment history contains the recorded amount and reference.", "financial", "/student/payments", "financial_record"],
  paymentFailed: ["Payment failed", "Your extra-hours payment failed. Review the request before retrying.", "financial", "/student/extra-hours", "financial_record"],
  paymentCancelled: ["Payment cancelled", "Your extra-hours payment was cancelled. No successful payment is recorded for this attempt.", "financial", "/student/extra-hours", "financial_record"],
  chargeDeferred: ["Charge deferred to next installment", "Your extra-hours charge was added to the confirmed installment. It remains unpaid; this is not a payment receipt.", "financial", "/student/payments", "financial_record"],
  paymentRefunded: ["Payment refunded to wallet", "Your extra-hours payment was refunded to your wallet. Review your payment history and wallet balance.", "financial", "/student/payments", "financial_record"],
  chargeCancelled: ["Deferred charge cancelled", "Your unpaid extra-hours charge was cancelled. No money was credited to your wallet.", "financial", "/student/payments", "financial_record"],
  graduationPlanAccepted: ["Graduation plan accepted", "Your graduation plan was accepted. Open your graduation plan to review it.", "academic", "/student/graduation-plan", "graduation_plan"],
  graduationPlanRejected: ["Graduation plan rejected", "Your graduation plan was rejected. Contact your advisor to review the decision.", "academic", "/profile", "graduation_plan"],
  exitExamApproved: ["Exit-exam request approved", "Your exit-exam request was approved. Contact your advisor to review the decision.", "academic", "/student/exit-exams", "exit_exam_request"],
  exitExamRejected: ["Exit-exam request rejected", "Your exit-exam request was rejected. Contact your advisor to review the decision.", "academic", "/profile", "exit_exam_request"],
} as const satisfies Record<string, readonly [string, string, NotificationCategory, string, string]>;

export type StudentNotificationEvent = keyof typeof STUDENT_NOTIFICATION_EVENTS;
export interface StudentNotificationInput {
  studentId: string;
  event: StudentNotificationEvent;
  entityId: string;
  /** Required for repeatable schedule transitions; use the committed schedule version. */
  revision?: number;
  extraHoursDetails?: { courses: string[]; requestedHours: number; note: string };
}

export function studentNotification(input: StudentNotificationInput, recipient: { id: string; role: UserRole }): NotificationPublishInput | null {
  const swap = input.event === "swapOpen" || input.event === "swapCompleted";
  if (recipient.role !== (swap ? "normalStudent" : "advisingStudent")) return null;
  if (input.event.startsWith("schedule") && (!Number.isSafeInteger(input.revision) || input.revision! < 1)) {
    throw new Error("Schedule notifications require the committed version.");
  }
  const [title, message, category, actionUrl, entityType] = STUDENT_NOTIFICATION_EVENTS[input.event];
  return { recipientId: recipient.id, eventKey: `student:${input.event}:${input.entityId}:${input.revision ?? 1}`,
    title, message: input.extraHoursDetails && (input.event === "extraHoursApproved" || input.event === "extraHoursRejected")
      ? message + " Courses: " + input.extraHoursDetails.courses.join(", ") + ". Requested hours: " + input.extraHoursDetails.requestedHours + ". Coordinator note: " + input.extraHoursDetails.note
      : message, category, actionUrl: input.event === "graduationPlanRejected" ? "/profile" : actionUrl, relatedEntity: { entityType, entityId: input.entityId } };
}
