import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursPaymentHandler } from "@/lib/extraHoursPaymentApi";
import { extraHoursPaymentService } from "@/services/extraHoursPaymentRuntime.service";
export const POST = createExtraHoursPaymentHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, extraHoursPaymentService);
