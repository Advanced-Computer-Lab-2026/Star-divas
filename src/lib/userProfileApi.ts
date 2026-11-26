import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { userProfileRepository } from "@/repositories/userProfile.repository";
import { ProfileCardAuthError, ProfileCardForbiddenError, UserProfileService } from "@/services/userProfile.service";
import type { ProfileCardActor } from "@/types/userProfile.types";

export const userProfileService = new UserProfileService(userProfileRepository);

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function resolveProfileCardActor(request: Request): Promise<ProfileCardActor | null> {
  const user = await getAuthenticatedActor(request);
  return user ? {
    userId: String(user._id), role: user.role, accountStatus: user.accountStatus,
    assignedAdvisorId: user.assignedAdvisorId ? String(user.assignedAdvisorId) : null,
  } : null;
}

export function profileCardJson(data: unknown) {
  return NextResponse.json({ success: true, data }, { headers });
}

export function profileCardError(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? "Check the highlighted fields.", details: z.flattenError(error) }, { status: 400, headers });
  }
  if (error instanceof ProfileCardAuthError) return NextResponse.json({ error: error.message }, { status: 401, headers });
  if (error instanceof ProfileCardForbiddenError) return NextResponse.json({ error: error.message }, { status: 403, headers });
  if (error instanceof DatabaseConnectionError || error instanceof DatabaseConfigurationError) {
    return NextResponse.json({ error: "We can't reach your university records right now. Please try again." }, { status: 503, headers });
  }
  console.error("Profile card request failed:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500, headers });
}

export function rejectCrossOrigin(request: Request) {
  return isSameOriginMutation(request) ? null
    : NextResponse.json({ error: "This request must come from the GUC Advising site." }, { status: 403, headers });
}
