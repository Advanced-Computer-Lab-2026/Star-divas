import { getAuthenticatedActor } from "@/lib/auth";
import { createProfileHandler } from "@/lib/profileApi";
import { profileService } from "@/services/profileRuntime.service";

export const GET = createProfileHandler(async (request) => {
  const actor = await getAuthenticatedActor(request, { allowDemo: false });
  return actor ? { userId: String(actor._id), accountStatus: actor.accountStatus } : null;
}, profileService);
