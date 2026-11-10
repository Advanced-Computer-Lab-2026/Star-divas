import { NextResponse } from "next/server";
import { advisingRulesErrorResponse } from "@/lib/advisingRulesApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { advisingRulesService } from "@/services/advisingRules.service";
import { advisingRulesQuerySchema, studentIdParamSchema } from "@/validators/advisingRules.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = studentIdParamSchema.safeParse(await context.params);
    const url = new URL(request.url);
    const query = advisingRulesQuerySchema.safeParse({
      termId: url.searchParams.get("termId") ?? undefined,
    });
    if (!params.success || !query.success) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    const actor = await getAuthenticatedActor(request);
    const data = await advisingRulesService.getRules(params.data.studentId, actor, query.data.termId);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return advisingRulesErrorResponse(error);
  }
}

