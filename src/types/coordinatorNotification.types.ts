import type { z } from "zod";
import type { coordinatorNotificationSchema } from "@/validators/coordinatorNotification.validator";

export type CoordinatorNotificationInput = z.infer<typeof coordinatorNotificationSchema>;
