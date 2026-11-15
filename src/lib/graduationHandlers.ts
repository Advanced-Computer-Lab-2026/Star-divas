import "server-only";
import { getAuthenticatedActor } from "./auth";
import { createGraduationHandlers } from "./graduationApi";
import { graduationService } from "@/services/graduationRuntime.service";
export const graduationHandlers = createGraduationHandlers(async request => {
  const actor = await getAuthenticatedActor(request);
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus,
    inAdvisingSystem: actor.inAdvisingSystem, studentId: actor.studentId } : null;
}, graduationService);
