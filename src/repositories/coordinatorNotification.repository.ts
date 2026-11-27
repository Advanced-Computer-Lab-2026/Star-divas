import "server-only";
import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { notificationRepository } from "./notification.repository";
import { coordinatorNotificationSchema } from "@/validators/coordinatorNotification.validator";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { coordinatorNotification } from "@/utils/coordinatorNotification.utils";

/** Integration hook, not a public endpoint or an independent request-submission workflow. */
export class CoordinatorNotificationRepository {
  prepare() { return notificationRepository.preparePublication(); }

  async publish(input: unknown, session: ClientSession): Promise<number> {
    const event = coordinatorNotificationSchema.parse(input);
    if (!session.inTransaction()) throw new Error("Coordinator notifications require the domain transaction.");
    await connectToDatabase();
    const student = await User.exists({ studentId: event.studentId, role: "advisingStudent" }).session(session).exec();
    if (!student) throw new Error("Coordinator notification requires an existing advising student.");
    // No faculty/department Coordinator scope exists in the current user schema.
    // All active Coordinators receive action-required events; never include Administrators.
    const recipients = User.find({ role: "coordinator", accountStatus: "active" })
      .select("_id email role").sort({ _id: 1 }).session(session).lean().cursor();
    let delivered = 0;
    try {
      for await (const user of recipients) {
        const recipient = { id: String(user._id), email: user.email, role: user.role };
        const notification = coordinatorNotification(event, recipient);
        if (notification) {
          await notificationRepository.publishOnce(notificationPublishSchema.parse(notification), recipient, session);
          delivered++;
        }
      }
    } finally { await recipients.close(); }
    return delivered;
  }
}

export const coordinatorNotificationRepository = new CoordinatorNotificationRepository();
