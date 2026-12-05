import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import { createOfficeHoursHandlers } from "@/lib/officeHoursApi";
import { OfficeHoursRepository } from "@/repositories/officeHours.repository";
import { OfficeHoursService } from "@/services/officeHours.service";

export const officeHoursService = new OfficeHoursService(new OfficeHoursRepository());

export const officeHoursHandlers = createOfficeHoursHandlers(async (request) => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { id: String(actor._id), role: actor.role } : null;
}, officeHoursService);
