import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { courseErrorResponse } from "@/app/api/courses/_http";
import { CourseImportValidationError, courseService } from "@/services/course.service";

export const runtime = "nodejs";
const MAX_CSV_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_CSV_BYTES) {
      return NextResponse.json({ error: "CSV files must be 2 MB or smaller." }, { status: 413 });
    }
    const csv = await request.text();
    if (Buffer.byteLength(csv, "utf8") > MAX_CSV_BYTES) {
      return NextResponse.json({ error: "CSV files must be 2 MB or smaller." }, { status: 413 });
    }
    const data = await courseService.importCsv(csv, actor);
    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error) {
    if (error instanceof CourseImportValidationError) {
      return NextResponse.json({ error: error.message, details: { rows: error.errors } }, { status: 400 });
    }
    return courseErrorResponse(error);
  }
}
