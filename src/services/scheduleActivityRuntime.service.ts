import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import { scheduleActivityRepository } from "@/repositories/scheduleActivity.repository";
import { ScheduleActivityService } from "@/services/scheduleActivity.service";
import type { ScheduleActivityActor } from "@/types/scheduleActivity.types";

export const scheduleActivityService = new ScheduleActivityService(scheduleActivityRepository);

/** Resolves the staff member only from the signed session cookie. */
export async function getScheduleActivityActor(request: Request): Promise<ScheduleActivityActor | null> {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}
