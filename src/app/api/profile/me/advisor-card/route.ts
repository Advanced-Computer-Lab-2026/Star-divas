import { profileCardError, profileCardJson, resolveProfileCardActor, userProfileService } from "@/lib/userProfileApi";

/** An advising student's assigned advisor: photo, bio, room and free hours. */
export async function GET(request: Request) {
  try {
    return profileCardJson(await userProfileService.getAdvisorCard(await resolveProfileCardActor(request)));
  } catch (error) {
    return profileCardError(error);
  }
}
