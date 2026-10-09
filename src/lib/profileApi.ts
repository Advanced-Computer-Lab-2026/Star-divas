import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { ProfileAuthenticationError, type ProfileService } from "@/services/profile.service";
import type { ProfileActor } from "@/types/profile.types";
import { profileQuerySchema } from "@/validators/profile.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export function createProfileHandler(
  getActor: (request: Request) => Promise<ProfileActor | null>,
  service: ProfileService,
) {
  return async function GET(request: Request) {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ProfileAuthenticationError("Sign in to view your profile.");
      const query = profileQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!query.success) {
        return NextResponse.json(
          { error: "Profile requests do not accept a user ID or filters.", details: z.flattenError(query.error) },
          { status: 400, headers },
        );
      }
      const data = await service.getOwnProfile(actor);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof ProfileAuthenticationError) {
        return NextResponse.json({ error: error.message }, { status: 401, headers });
      }
      if (error instanceof DatabaseConnectionError || error instanceof DatabaseConfigurationError) {
        return NextResponse.json(
          { error: "We can't reach your university records right now. Please try again." },
          { status: 503, headers },
        );
      }
      console.error("Unable to load profile:", error);
      return NextResponse.json({ error: "Internal server error" }, { status: 500, headers });
    }
  };
}
