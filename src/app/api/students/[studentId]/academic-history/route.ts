import { NextResponse } from "next/server";
import { academicErrorResponse } from "@/lib/academicApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicHistoryService } from "@/services/academicHistory.service";
import {
  academicHistoryQuerySchema,
  academicStudentParamSchema,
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
      section: url.searchParams.get("section") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!params.success || !query.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: {
            params: params.success ? undefined : params.error.flatten(),
            query: query.success ? undefined : query.error.flatten(),
          },
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const data = await academicHistoryService.getAcademicHistory(
      params.data.studentId,
      actor,
      query.data.termId,
      query.data.page,
      query.data.pageSize,
      query.data.section
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return academicErrorResponse(error);
  }
}
