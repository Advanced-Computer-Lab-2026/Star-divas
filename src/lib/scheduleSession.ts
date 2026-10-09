/**
 * File overview: Isolates the authentication handoff that will obtain the
 * trusted signed-in user from the shared requirement 1 session implementation.
 */
import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import type { ScheduleViewer } from "@/types/schedule.types";

/**
 * Adapts the verified cookie/current-account result to the narrow schedule
 * authorization contract. Schedule data always requires the signed session;
 * caller-selected development identity headers are deliberately rejected.
 */
export async function getScheduleViewer(request: Request): Promise<ScheduleViewer | null> {
  const actor = await getAuthenticatedActor(request, { allowDemo: false });
  if (!actor) return null;
  return {
    userId: actor._id.toString(),
    role: actor.role,
    accountStatus: actor.accountStatus,
    studentId: actor.studentId,
    inAdvisingSystem: actor.inAdvisingSystem,
  };
}
