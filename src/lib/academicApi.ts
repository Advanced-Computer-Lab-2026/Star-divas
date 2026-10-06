import { NextResponse } from "next/server";
import {
  AcademicAuthenticationError,
  AcademicAuthorizationError,
  AcademicDeadlineError,
  AcademicNotFoundError,
} from "@/services/academicHistory.service";

export function academicErrorResponse(error: unknown): NextResponse {
  if (error instanceof AcademicAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof AcademicAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof AcademicNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof AcademicDeadlineError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  console.error("Academic API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
