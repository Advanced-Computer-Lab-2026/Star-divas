import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";
import { COORDINATOR_NOTIFICATION_EVENTS } from "@/constants/coordinatorNotifications";
import { notificationIdSchema } from "./notification.validator";

/** Internal contract: the authorized writer supplies its persisted pending-request event. */
export const coordinatorNotificationSchema = z.object({
  event: z.enum(COORDINATOR_NOTIFICATION_EVENTS),
  entityId: notificationIdSchema,
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID),
  // Persist this on the source event/request; increment only for a new review cycle.
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();
