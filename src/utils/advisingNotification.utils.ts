import type { NotificationPublishInput, NotificationRecipient } from "@/types/notification.types";
import type { SlotChangeRecord } from "@/types/scheduleRequest.types";

type Recipient = NotificationRecipient & { fullName: string };
export interface AdvisingNotification {
  input: NotificationPublishInput;
  recipient: NotificationRecipient;
}

/** The recipient is resolved from the current assignment, not the request's historical advisorId. */
export function advisorSlotChangeNotification(
  request: Pick<SlotChangeRecord, "id" | "studentId" | "term" | "courseCode" | "status">,
  advisor: NotificationRecipient,
): AdvisingNotification | null {
  if (advisor.role !== "advisor" || (request.status !== "pending" && request.status !== "withdrawn")) return null;
  const submitted = request.status === "pending";
  return { recipient: advisor, input: {
    recipientId: advisor.id, eventKey: `advisor-slot-change:${request.id}:${submitted ? "submitted" : "withdrawn"}`,
    category: "schedule", title: submitted ? "Slot-change request submitted" : "Slot-change request withdrawn",
    message: `Your assigned student ${request.studentId} ${submitted ? "submitted" : "withdrew"} a slot-change request for ${request.courseCode}. Request: ${request.id}.`,
    actionUrl: `/advising/slot-changes?term=${encodeURIComponent(request.term)}`,
    relatedEntity: { entityType: "slot_change_request", entityId: request.id },
  } };
}

/** Maps already-authorized domain events; persistence joins their existing transaction. */
export function membershipNotification(eventId: string, advisor: Recipient, added: boolean): AdvisingNotification {
  return {
    recipient: advisor,
    input: {
      recipientId: advisor.id, eventKey: `advisor-membership:${eventId}`,
      category: "system",
      title: added ? "Added to the advising system" : "Removed from the advising system",
      message: `A coordinator has ${added ? "added you to" : "removed you from"} the advising system. Your previous advising activity is preserved.`,
      actionUrl: "/profile",
      relatedEntity: { entityType: "advisor_membership", entityId: eventId },
    },
  };
}

export function assignmentNotifications(
  eventId: string, student: Recipient & { studentId: string }, advisor: Recipient,
  previousAdvisor: Recipient | null,
): AdvisingNotification[] {
  const eventKey = `advisor-assignment:${eventId}`;
  const relatedEntity = { entityType: "advisor_assignment", entityId: eventId };
  const notifications: AdvisingNotification[] = [
    {
      recipient: student,
      input: {
        recipientId: student.id, eventKey, category: "academic", relatedEntity,
        title: "Your assigned advisor has been updated",
        message: `${advisor.fullName} (${advisor.email}) is now your assigned advisor.`,
        actionUrl: "/profile",
      },
    },
    {
      recipient: advisor,
      input: {
        recipientId: advisor.id, eventKey, category: "academic", relatedEntity,
        title: "New student assignment",
        message: `${student.fullName} (${student.studentId}) has been assigned to you.`,
        actionUrl: `/advisor/students/${encodeURIComponent(student.studentId)}`,
      },
    },
  ];
  if (previousAdvisor && previousAdvisor.id !== advisor.id) notifications.push({
    recipient: previousAdvisor,
    input: {
      recipientId: previousAdvisor.id, eventKey, category: "academic", relatedEntity,
      title: "Student reassigned",
      message: `${student.fullName} (${student.studentId}) is now assigned to another advisor. Previous advising history is preserved.`,
      actionUrl: "/advisor/students",
    },
  });
  return notifications;
}
