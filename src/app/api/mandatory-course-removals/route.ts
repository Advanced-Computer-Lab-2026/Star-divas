import { NextResponse } from "next/server";
import { advisingRulesErrorResponse } from "@/lib/advisingRulesApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { advisingRulesService } from "@/services/advisingRules.service";
import { removalListQuerySchema } from "@/validators/advisingRules.validator";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = removalListQuerySchema.safeParse({
      search: url.searchParams.get("search") ?? undefined,
      advisorId: url.searchParams.get("advisorId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      fromDate: url.searchParams.get("fromDate") ?? undefined,
      toDate: url.searchParams.get("toDate") ?? undefined,
    });
    if (!query.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    const actor = await getAuthenticatedActor(request);
    const data = await advisingRulesService.listRemovals(actor, query.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return advisingRulesErrorResponse(error);
  }
}

