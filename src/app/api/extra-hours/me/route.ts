import { getAuthenticatedActor } from "@/lib/auth";
import { createStudentExtraHoursHandler } from "@/lib/studentExtraHoursApi";
import { studentExtraHoursService } from "@/services/studentExtraHoursRuntime.service";
export const GET = createStudentExtraHoursHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, studentExtraHoursService);
