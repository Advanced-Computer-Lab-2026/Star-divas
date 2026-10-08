import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { AdvisorError } from "@/services/advisor.errors";
import { listAdvisorMembershipNotifications } from "@/services/advisorMembershipNotification.service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const data = await listAdvisorMembershipNotifications({ id: String(actor._id), role: actor.role });
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AdvisorError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Failed to load advisor membership notifications", error);
    return NextResponse.json({ error: "Unable to load membership notifications" }, { status: 503 });
  }
}
