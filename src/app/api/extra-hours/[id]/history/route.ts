import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursHistoryHandler } from "@/lib/extraHoursHistoryApi";
import { extraHoursHistoryService } from "@/services/extraHoursHistoryRuntime.service";
export const GET = createExtraHoursHistoryHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, extraHoursHistoryService, true);
