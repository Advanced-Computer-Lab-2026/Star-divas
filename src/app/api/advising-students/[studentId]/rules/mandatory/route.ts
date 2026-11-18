import { NextResponse } from "next/server";
import { advisingRulesErrorResponse, assertSameOrigin } from "@/lib/advisingRulesApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { advisingRulesService } from "@/services/advisingRules.service";
import { mandatorySelectionSchema, studentIdParamSchema } from "@/validators/advisingRules.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const params = studentIdParamSchema.safeParse(await context.params);
    const body = mandatorySelectionSchema.safeParse(await request.json().catch(() => null));
    if (!params.success || !body.success) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    const actor = await getAuthenticatedActor(request);
    const data = await advisingRulesService.saveMandatoryCourses(params.data.studentId, actor, body.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return advisingRulesErrorResponse(error);
  }
}
