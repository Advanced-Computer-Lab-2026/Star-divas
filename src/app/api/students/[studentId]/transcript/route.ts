import { NextResponse } from "next/server";
import { academicErrorResponse } from "@/lib/academicApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicHistoryService } from "@/services/academicHistory.service";
import {
  academicStudentParamSchema,
  transcriptQuerySchema,
} from "@/validators/academicHistory.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = academicStudentParamSchema.safeParse(await context.params);
    const url = new URL(request.url);
    const query = transcriptQuerySchema.safeParse({
      academicYear: url.searchParams.get("academicYear") ?? undefined,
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
    const data = query.data.academicYear === "all"
      ? await academicHistoryService.getFullTranscript(params.data.studentId, actor)
      : await academicHistoryService.getTranscript(params.data.studentId, query.data.academicYear, actor);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return academicErrorResponse(error);
  }
}
