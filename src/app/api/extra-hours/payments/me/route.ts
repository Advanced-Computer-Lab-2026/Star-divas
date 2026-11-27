import { getAuthenticatedActor } from "@/lib/auth";
import { createStudentPaymentsHandler } from "@/lib/studentPaymentsApi";
import { studentPaymentsService } from "@/services/studentPaymentsRuntime.service";
export const GET = createStudentPaymentsHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, studentPaymentsService);
