import { NextResponse } from "next/server";
import { academicErrorResponse } from "@/lib/academicApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicHistoryService } from "@/services/academicHistory.service";
import {
  academicHistoryQuerySchema,
  academicStudentParamSchema,
  updatePreferencesSchema,
} from "@/validators/academicHistory.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = academicStudentParamSchema.safeParse(await context.params);
    const url = new URL(request.url);
    const query = academicHistoryQuerySchema.safeParse({
      termId: url.searchParams.get("termId") ?? undefined,
    });
    if (!params.success || !query.success) {
      return NextResponse.json(
        { error: "Validation failed" },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const data = await academicHistoryService.getPreferences(
      params.data.studentId,
      actor,
      query.data.termId
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return academicErrorResponse(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const params = academicStudentParamSchema.safeParse(await context.params);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }
    const input = updatePreferencesSchema.safeParse(body);
    if (!params.success || !input.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: {
            params: params.success ? undefined : params.error.flatten(),
            body: input.success ? undefined : input.error.flatten(),
          },
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const data = await academicHistoryService.updatePreferences(
      params.data.studentId,
      input.data,
      actor
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return academicErrorResponse(error);
  }
}
