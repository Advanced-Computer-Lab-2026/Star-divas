import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicPlannerErrorResponse } from "@/lib/academicPlannerApi";
import { academicPlannerService } from "@/services/academicPlanner.service";
import {
  academicPlannerParamSchema, deleteGpaScenarioQuerySchema, saveGpaScenarioSchema,
} from "@/validators/academicPlanner.validator";

interface RouteContext { params: Promise<{ studentId: string }> }

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = academicPlannerParamSchema.safeParse(await context.params);
    if (!params.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    const data = await academicPlannerService.listScenarios(params.data.studentId, await getAuthenticatedActor(request));
    return NextResponse.json({ success: true, data });
  } catch (error) { return academicPlannerErrorResponse(error); }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const params = academicPlannerParamSchema.safeParse(await context.params);
    const body = await request.json().catch(() => null);
    const input = saveGpaScenarioSchema.safeParse(body);
    if (!params.success || !input.success) {
      return NextResponse.json({ error: "Validation failed", details: input.success ? undefined : input.error.flatten() }, { status: 400 });
    }
    const data = await academicPlannerService.saveScenario(params.data.studentId, input.data, await getAuthenticatedActor(request));
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) { return academicPlannerErrorResponse(error); }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const params = academicPlannerParamSchema.safeParse(await context.params);
    const query = deleteGpaScenarioQuerySchema.safeParse({ scenarioId: new URL(request.url).searchParams.get("scenarioId") });
    if (!params.success || !query.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    const data = await academicPlannerService.deleteScenario(
      params.data.studentId, query.data.scenarioId, await getAuthenticatedActor(request),
    );
    return NextResponse.json({ success: true, data });
  } catch (error) { return academicPlannerErrorResponse(error); }
}

