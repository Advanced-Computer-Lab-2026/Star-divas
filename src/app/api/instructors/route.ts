import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  courseOfferingService, OfferingAuthenticationError, OfferingAuthorizationError,
} from "@/services/courseOffering.service";

export const runtime = "nodejs";

/**
 * GET /api/instructors
 * Returns distinct instructor names aggregated from course offerings,
 * supplemented with standard academic staff names.
 */
export async function GET(request: Request) {
  try {
    const sorted = await courseOfferingService.getInstructorNames(await getAuthenticatedActor(request));

    return NextResponse.json(
      { success: true, data: sorted },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    if (err instanceof OfferingAuthenticationError) return NextResponse.json({ error: err.message }, { status: 401 });
    if (err instanceof OfferingAuthorizationError) return NextResponse.json({ error: err.message }, { status: 403 });
    console.error("Error fetching aggregated instructors:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
