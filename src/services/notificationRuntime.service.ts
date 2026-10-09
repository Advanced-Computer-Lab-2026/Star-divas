import "server-only";
import { notificationRepository } from "@/repositories/notification.repository";
import { NotificationService } from "@/services/notification.service";
import { NotificationPublisherService } from "@/services/notificationPublisher.service";

export const notificationService = new NotificationService(notificationRepository);
export const notificationPublisherService = new NotificationPublisherService(notificationRepository);
