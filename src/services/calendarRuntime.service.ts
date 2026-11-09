import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import { createCalendarTokenCipher } from "@/lib/calendarTokenCipher";
import { googleCalendarClient } from "@/lib/googleCalendarClient";
import { calendarRepository } from "@/repositories/calendar.repository";
import { CalendarSyncService } from "@/services/calendar.service";
import type { CalendarActor } from "@/types/calendar.types";

export const calendarSyncService = new CalendarSyncService(
  calendarRepository, googleCalendarClient, createCalendarTokenCipher(),
);

/** Resolves the student only from the signed session cookie. */
export async function getCalendarActor(request: Request): Promise<CalendarActor | null> {
  const actor = await getAuthenticatedActor(request);
  return actor ? {
    userId: String(actor._id),
    role: actor.role,
    accountStatus: actor.accountStatus,
    studentId: actor.studentId ?? null,
  } : null;
}
