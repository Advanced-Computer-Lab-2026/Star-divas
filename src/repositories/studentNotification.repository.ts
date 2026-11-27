import "server-only";
import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { notificationRepository } from "@/repositories/notification.repository";
import { studentNotification, type StudentNotificationInput } from "@/utils/studentNotification.utils";
import { notificationPublishSchema } from "@/validators/notification.validator";

/** Compose inside the authorized domain writer's transaction, never after commit. */
export class StudentNotificationRepository {
  prepare() { return notificationRepository.preparePublication(); }

  async publish(input: StudentNotificationInput, session: ClientSession): Promise<void> {
    if (!session.inTransaction()) throw new Error("Student notifications require the domain transaction.");
    await connectToDatabase();
    const user = await User.findOne({ studentId: input.studentId, accountStatus: "active" })
      .select("_id email role").session(session).lean().exec();
    if (!user) return; // Deleted/inactive students must not receive new alerts.
    const recipient = { id: String(user._id), email: user.email, role: user.role };
    const notification = studentNotification(input, recipient);
    if (notification) await notificationRepository.publishOnce(notificationPublishSchema.parse(notification), recipient, session);
  }
}

export const studentNotificationRepository = new StudentNotificationRepository();
