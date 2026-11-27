import { NextResponse } from "next/server";
import { academicErrorResponse } from "@/lib/academicApi";
import { getAuthenticatedActor } from "@/lib/auth";
import { academicHistoryService } from "@/services/academicHistory.service";
import { createTranscriptPdf } from "@/utils/transcriptPdf";
import {
  academicStudentParamSchema,
  transcriptPdfQuerySchema,
} from "@/validators/academicHistory.validator";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = academicStudentParamSchema.safeParse(await context.params);
    const url = new URL(request.url);
    const query = transcriptPdfQuerySchema.safeParse({
      academicYear: url.searchParams.get("academicYear"),
    });
    if (!params.success || !query.success) {
      return NextResponse.json(
        { error: "Validation failed" },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const pdf = query.data.academicYear === "all"
      ? await createTranscriptPdf(await academicHistoryService.getFullTranscript(params.data.studentId, actor))
      : await createTranscriptPdf(await academicHistoryService.getTranscript(params.data.studentId, query.data.academicYear, actor));
    const safeYear = query.data.academicYear === "all" ? "all-years" : query.data.academicYear.replace("/", "-");

    return new Response(Buffer.from(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="transcript-${params.data.studentId}-${safeYear}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return academicErrorResponse(error);
  }
}
