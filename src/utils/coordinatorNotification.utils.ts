import { COORDINATOR_NOTIFICATION_CONTENT } from "@/constants/coordinatorNotifications";
import type { CoordinatorNotificationInput } from "@/types/coordinatorNotification.types";
import type { NotificationPublishInput, NotificationRecipient } from "@/types/notification.types";

export function coordinatorNotification(input: CoordinatorNotificationInput, recipient: NotificationRecipient): NotificationPublishInput | null {
  if (recipient.role !== "coordinator") return null;
  const content = COORDINATOR_NOTIFICATION_CONTENT[input.event];
  return {
    recipientId: recipient.id, eventKey: `coordinator:${input.event}:${input.entityId}:${input.revision}`,
    title: content.title, category: content.category,
    message: `A ${content.subject} for student ${input.studentId} requires Coordinator review. Request: ${input.entityId}.`,
    actionUrl: input.event === "graduationPlanSubmitted" ? `/advising/graduation-plans/${input.entityId}`
      : input.event === "extraHoursRequested" ? "/coordinator/extra-hours"
      : input.event === "financialReversalRequested" ? "/coordinator/financial-reversals"
      : input.event === "exitExamRequested" ? "/coordinator/exit-exams"
      : input.event === "mandatoryRemovalRequested" ? "/coordinator/mandatory-removals"
      : `/coordinator/students/${encodeURIComponent(input.studentId)}`,
    relatedEntity: { entityType: content.entityType, entityId: input.entityId },
  };
}
