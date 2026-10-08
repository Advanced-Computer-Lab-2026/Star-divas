import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { authErrorResponse } from "@/lib/authApi";
import { toSessionUser } from "@/services/auth.service";

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    return NextResponse.json(
      { user: toSessionUser(actor) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
