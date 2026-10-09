import { getAuthenticatedActor } from "@/lib/auth";
import { createNotificationHandlers } from "@/lib/notificationApi";
import { notificationService } from "@/services/notificationRuntime.service";

export const { PATCH } = createNotificationHandlers(async (request) => {
  const actor = await getAuthenticatedActor(request, { allowDemo: false });
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, notificationService);
