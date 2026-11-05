import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursFinancialReversalHandler } from "@/lib/extraHoursFinancialReversalApi";
import { extraHoursFinancialReversalService } from "@/services/extraHoursFinancialReversalRuntime.service";

export const POST = createExtraHoursFinancialReversalHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? {
    userId: String(actor._id),
    role: actor.role,
    accountStatus: actor.accountStatus,
  } : null;
}, extraHoursFinancialReversalService);
