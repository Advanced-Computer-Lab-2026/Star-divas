import {
  profileCardError, profileCardJson, rejectCrossOrigin, resolveProfileCardActor, userProfileService,
} from "@/lib/userProfileApi";
import { updateProfileCardSchema } from "@/validators/userProfile.validator";

/** The signed-in user's own bio, photo and (staff) room and free hours. */
export async function GET(request: Request) {
  try {
    return profileCardJson(await userProfileService.getOwn(await resolveProfileCardActor(request)));
  } catch (error) {
    return profileCardError(error);
  }
}

export async function PATCH(request: Request) {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  try {
    const actor = await resolveProfileCardActor(request);
    // Authenticate before validating the body.
    await userProfileService.getOwn(actor);
    const body = updateProfileCardSchema.parse(await request.json().catch(() => ({})));
    return profileCardJson(await userProfileService.updateOwn(actor, body));
  } catch (error) {
    return profileCardError(error);
  }
}
