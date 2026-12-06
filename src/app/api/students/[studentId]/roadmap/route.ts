import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicPlannerErrorResponse } from "@/lib/academicPlannerApi";
import { academicPlannerService } from "@/services/academicPlanner.service";
import { academicPlannerParamSchema } from "@/validators/academicPlanner.validator";

interface RouteContext { params: Promise<{ studentId: string }> }

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = academicPlannerParamSchema.safeParse(await context.params);
    if (!params.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    const data = await academicPlannerService.roadmap(params.data.studentId, await getAuthenticatedActor(request));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return academicPlannerErrorResponse(error);
  }
}

