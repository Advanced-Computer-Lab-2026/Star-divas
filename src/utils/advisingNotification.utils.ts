import type { NotificationPublishInput, NotificationRecipient } from "@/types/notification.types";

type Recipient = NotificationRecipient & { fullName: string };
export interface AdvisingNotification {
  input: NotificationPublishInput;
  recipient: NotificationRecipient;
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
