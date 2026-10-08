import { NextResponse } from "next/server";
import {
  DatabaseConfigurationError,
  DatabaseConnectionError,
} from "@/lib/db";
import {
  CourseAuthenticationError,
  CourseAuthorizationError,
  CourseConflictError,
  CourseNotFoundError,
  CoursePrerequisiteError,
  CourseReferencedError,
} from "@/services/course.service";

export function courseErrorResponse(error: unknown): NextResponse {
  if (
    error instanceof DatabaseConfigurationError ||
    error instanceof DatabaseConnectionError ||
    (error instanceof Error && error.name === "MongooseServerSelectionError")
  ) {
    console.error("Course catalogue database unavailable:", error);
    return NextResponse.json(
      { error: "The course catalogue database is unavailable" },
      { status: 503 }
    );
  }
  if (error instanceof CourseAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof CourseAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof CourseNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof CourseConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof CoursePrerequisiteError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }
  if (error instanceof CourseReferencedError) {
    return NextResponse.json(
      {
        error: error.message,
        details: { references: error.references },
      },
      { status: 409 }
    );
  }

  console.error("Course catalogue API error:", error);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}

export async function parseJsonBody(
  request: Request
): Promise<{ body: unknown } | { response: NextResponse }> {
  try {
    return { body: await request.json() };
  } catch {
    return {
      response: NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      ),
    };
  }
}
