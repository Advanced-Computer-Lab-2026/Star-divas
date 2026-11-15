import { NextResponse } from "next/server";
import { advisingRulesErrorResponse, assertSameOrigin } from "@/lib/advisingRulesApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { advisingRulesService } from "@/services/advisingRules.service";
import { removalDecisionSchema, removalIdParamSchema } from "@/validators/advisingRules.validator";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = removalIdParamSchema.safeParse(await context.params);
    if (!params.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    const actor = await getAuthenticatedActor(request);
    const data = await advisingRulesService.getRemoval(actor, params.data.id);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return advisingRulesErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const params = removalIdParamSchema.safeParse(await context.params);
    const body = removalDecisionSchema.safeParse(await request.json().catch(() => null));
    if (!params.success || !body.success) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    const actor = await getAuthenticatedActor(request);
    const data = await advisingRulesService.decideRemoval(actor, params.data.id, body.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return advisingRulesErrorResponse(error);
  }
}
