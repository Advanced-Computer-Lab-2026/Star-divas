import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursChoiceHandler } from "@/lib/extraHoursChoiceApi";
import { extraHoursChoiceService } from "@/services/studentExtraHoursRuntime.service";
export const PATCH = createExtraHoursChoiceHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, extraHoursChoiceService);
