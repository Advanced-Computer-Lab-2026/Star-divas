import "server-only";
import { studentNotificationRepository } from "./studentNotification.repository";
import { Types, type ClientSession } from "mongoose";
import { User } from "@/models/User";
import { notificationRepository } from "@/repositories/notification.repository";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { safeNotificationActionUrl } from "@/utils/notification.utils";

export type GraduationEvent = "created" | "saved" | "deleted" | "submitted" | "accepted" | "returned" | "exitRequested" | "exitApproved" | "exitRejected";
const titles: Record<GraduationEvent, string> = {
  created: "Graduation draft created", saved: "Graduation draft saved", deleted: "Graduation draft deleted",
  submitted: "Graduation plan submitted", accepted: "Graduation plan accepted", returned: "Graduation plan returned for correction",
  exitRequested: "Exit-exam request submitted", exitApproved: "Exit-exam request approved", exitRejected: "Exit-exam request rejected",
};
/** Publish in the domain transaction: failures roll back both the event and its notifications. */
export async function publishGraduationEvent(event: GraduationEvent, record: { id: string; advisorId: string; studentId: string; version: number; courseCode?: string; coordinatorNote?: string | null }, session: ClientSession) {
  if (event === "returned") await studentNotificationRepository.publish({ event: "graduationPlanRejected", studentId: record.studentId, entityId: record.id, revision: record.version }, session);
  const exit = event.startsWith("exit");
  const studentVisible = event === "accepted" || exit;
  const coordinatorVisible = event === "submitted" || event === "exitRequested";
  const recipientsFilter: Record<string, unknown>[] = [
    { _id: new Types.ObjectId(record.advisorId) },
    ...(studentVisible ? [{ studentId: record.studentId, role: { $in: ["advisingStudent", "normalStudent"] } }] : []),
    ...(coordinatorVisible ? [{ role: "coordinator" }] : []),
  ];
  const recipients = await User.find({ accountStatus: "active", $or: recipientsFilter }).select("_id email role").session(session).lean();
  for (const recipient of recipients) {
    const url = exit ? recipient.role === "advisor" ? "/advisor/exit-exams/requests" : recipient.role === "coordinator" ? "/coordinator/exit-exams" : "/student/exit-exams"
      : recipient.role === "advisor" ? "/advisor/graduation-plans" : recipient.role === "coordinator" ? "/coordinator/graduation-plans" : "/student/graduation-plan";
    const input = notificationPublishSchema.parse({
      recipientId: String(recipient._id), eventKey: `graduation:${exit ? "exit" : "plan"}:${record.id}:${event}:v${record.version}`,
      category: "academic", title: titles[event],
      message: `${titles[event]} for student ${record.studentId}${record.courseCode ? ` (${record.courseCode})` : ""}.${record.coordinatorNote ? ` Coordinator response: ${record.coordinatorNote}` : ""}`,
      ...(safeNotificationActionUrl(url, recipient.role) ? { actionUrl: url } : {}),
      relatedEntity: { entityType: exit ? "exit_exam_request" : "graduation_plan", entityId: record.id },
    });
    await notificationRepository.publishOnce(input, { id: String(recipient._id), email: recipient.email, role: recipient.role }, session);
  }
}
