import "server-only";
import type { NotificationRepositoryPort } from "@/types/notification.types";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { safeNotificationActionUrl } from "@/utils/notification.utils";

/** Domain services call this after their event is durably saved, retrying with the same eventKey. */
export class NotificationPublisherService {
  constructor(private readonly repository: NotificationRepositoryPort) {}

  async publish(input: unknown): Promise<{ id: string }> {
    const data = notificationPublishSchema.parse(input);
    const recipient = await this.repository.findRecipient(data.recipientId);
    if (!recipient) throw new Error("Notification recipient does not exist.");
    if (data.actionUrl && !safeNotificationActionUrl(data.actionUrl, recipient.role)) {
      throw new Error("Notification action is unavailable to the recipient's role.");
    }
    const record = await this.repository.publishOnce(data, recipient);
    return { id: record.id };
  }
}
