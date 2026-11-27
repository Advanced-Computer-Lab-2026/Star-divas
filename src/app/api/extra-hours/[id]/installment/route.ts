import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursInstallmentHandler } from "@/lib/extraHoursPaymentApi";
import { extraHoursPaymentService } from "@/services/extraHoursPaymentRuntime.service";
const handler = createExtraHoursInstallmentHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, extraHoursPaymentService);
export const GET = handler;
export const POST = handler;
