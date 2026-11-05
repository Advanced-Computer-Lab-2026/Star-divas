import { getAuthenticatedActor } from "@/lib/auth";
import { createExtraHoursFinancialRecordExportHandler } from "@/lib/extraHoursFinancialRecordExportApi";
import { extraHoursFinancialRecordService } from "@/services/extraHoursFinancialRecordRuntime.service";

export const GET = createExtraHoursFinancialRecordExportHandler(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? {
    userId: String(actor._id),
    role: actor.role,
    accountStatus: actor.accountStatus,
  } : null;
}, extraHoursFinancialRecordService);
