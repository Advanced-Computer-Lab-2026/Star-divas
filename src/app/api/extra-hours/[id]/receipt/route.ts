import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursReceiptHandler } from "@/lib/extraHoursPaymentApi";
import { extraHoursPaymentService } from "@/services/extraHoursPaymentRuntime.service";
export const runtime = "nodejs";
export const GET = createExtraHoursReceiptHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, extraHoursPaymentService);
