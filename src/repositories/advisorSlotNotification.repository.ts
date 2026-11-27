import "server-only";
import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { notificationRepository } from "@/repositories/notification.repository";
import { advisorSlotChangeNotification } from "@/utils/advisingNotification.utils";
import { notificationPublishSchema } from "@/validators/notification.validator";
import type { SlotChangeRecord } from "@/types/scheduleRequest.types";

export class AdvisorSlotNotificationRepository {
  async publish(request: SlotChangeRecord, session: ClientSession): Promise<void> {
    if (!session.inTransaction()) throw new Error("Advisor notifications require the slot-change transaction.");
    if (request.status !== "pending" && request.status !== "withdrawn") return;
    await connectToDatabase();
    // The submitting/withdrawing service touches this same student to serialize reassignment.
    const student = await User.findOne({ studentId: request.studentId, role: "advisingStudent", accountStatus: "active" })
      .select("assignedAdvisorId").session(session).lean().exec();
    if (!student?.assignedAdvisorId) return;
    // Serialize delivery with removal/deactivation of this Advisor.
    const advisor = await User.findOneAndUpdate({ _id: student.assignedAdvisorId, role: "advisor",
      accountStatus: "active", inAdvisingSystem: true }, { $inc: { advisorRevision: 1 } },
    { session, returnDocument: "after" }).select("_id email role").lean().exec();
    if (!advisor) return;
    const notification = advisorSlotChangeNotification(request, { id: String(advisor._id), email: advisor.email, role: advisor.role });
    if (notification) await notificationRepository.publishOnce(notificationPublishSchema.parse(notification.input), notification.recipient, session);
  }
}

export const advisorSlotNotificationRepository = new AdvisorSlotNotificationRepository();
