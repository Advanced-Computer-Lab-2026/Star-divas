/**
 * File overview: Isolates the authentication handoff that will obtain the
 * trusted signed-in user from requirement 1 for Student Schedule requests.
 */
import { cookies } from "next/headers";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import type { ScheduleViewer } from "@/types/schedule.types";

/**
 * Resolves the viewer from the signed `guc_session` cookie issued by
 * requirement 1 (login). The account is re-read on every call, so deactivation,
 * password resets, and advisor removal take effect immediately.
 */
export async function getScheduleViewer(): Promise<ScheduleViewer | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) return null;
  return {
    userId: actor._id.toString(),
    role: actor.role,
    accountStatus: actor.accountStatus,
    studentId: actor.studentId,
    inAdvisingSystem: actor.inAdvisingSystem,
  };
}
