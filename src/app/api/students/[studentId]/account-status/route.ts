import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  StudentAccountAuthenticationError,
  StudentAccountAuthorizationError,
  StudentAccountNotFoundError,
  studentAccountService,
} from "@/services/student-account.service";
import {
  studentAccountIdSchema,
  studentAccountStatusSchema,
} from "@/validators/student-account.validator";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    const { studentId: rawStudentId } = await context.params;
    const studentId = studentAccountIdSchema.safeParse(rawStudentId);
    if (!studentId.success) {
      return NextResponse.json({ error: "Invalid student ID" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }
    const parsed = studentAccountStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = await studentAccountService.updateStatus(
      studentId.data,
      parsed.data.accountStatus,
      actor
    );
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof StudentAccountAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof StudentAccountAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof StudentAccountNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Student account status update API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
