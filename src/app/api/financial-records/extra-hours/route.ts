import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursFinancialRecordHandler } from "@/lib/extraHoursFinancialRecordApi";
import { extraHoursFinancialRecordService } from "@/services/extraHoursFinancialRecordRuntime.service";

export const GET = createExtraHoursFinancialRecordHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? {
    userId: String(actor._id),
    role: actor.role,
    accountStatus: actor.accountStatus,
  } : null;
}, extraHoursFinancialRecordService);
