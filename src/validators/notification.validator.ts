import { z } from "zod";
import { NOTIFICATION_CATEGORIES } from "@/constants";
import { safeNotificationActionUrl } from "@/utils/notification.utils";

export const notificationIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid notification ID.");
const statusSchema = z.enum(["all", "unread", "read"]);
const cursorPayloadSchema = z.object({
  version: z.literal(1),
  recipientId: notificationIdSchema,
  createdAt: z.iso.datetime({ precision: 3 }),
  id: notificationIdSchema,
  status: statusSchema,
  category: z.enum(NOTIFICATION_CATEGORIES).nullable(),
}).strict();

const cursorSchema = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, context) => {
    try {
      return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Invalid notification cursor." });
      return z.NEVER;
    }
  }).pipe(cursorPayloadSchema);

export const notificationQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("20").transform(Number)
    .refine(value => value >= 1 && value <= 50, "Choose between 1 and 50 notifications."),
  status: statusSchema.default("all"),
  category: z.enum(NOTIFICATION_CATEGORIES).optional(),
  cursor: cursorSchema.optional(),
}).strict();

export const notificationReadParamsSchema = z.object({ id: notificationIdSchema }).strict();
export const notificationEmptyQuerySchema = z.object({}).strict();

/** Internal publishers are validated too; there is deliberately no public create endpoint. */
export const notificationPublishSchema = z.object({
  recipientId: notificationIdSchema,
  eventKey: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(4000),
  category: z.enum(NOTIFICATION_CATEGORIES),
  actionUrl: z.string().max(1024).refine(value => safeNotificationActionUrl(value) !== null,
    "Use a local application page.").optional(),
  relatedEntity: z.object({
    entityType: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
    entityId: notificationIdSchema,
  }).strict().optional(),
}).strict();
