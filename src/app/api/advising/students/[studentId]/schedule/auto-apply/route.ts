/**
 * File overview: POST /api/advising/students/[studentId]/schedule/auto-apply
 * Atomically applies a chosen auto-generated candidate to the student's draft
 * schedule, releasing replaced seats and reserving new ones in one transaction.
 */
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { autoApplySchema } from "@/validators/autoSchedule.validator";
import {
  AutoScheduleAuthenticationError,
  AutoScheduleAuthorizationError,
  AutoScheduleCapacityError,
  AutoScheduleConflictError,
  AutoScheduleDeadlineError,
  AutoScheduleNotFoundError,
  AutoScheduleValidationError,
  autoScheduleService,
} from "@/services/autoSchedule.service";

export const runtime = "nodejs";

function mapError(error: unknown) {
  if (error instanceof AutoScheduleAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof AutoScheduleAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof AutoScheduleNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (
    error instanceof AutoScheduleValidationError ||
    error instanceof AutoScheduleDeadlineError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (
    error instanceof AutoScheduleConflictError ||
    error instanceof AutoScheduleCapacityError
  ) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  console.error("Auto-apply schedule API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const actor = await getAuthenticatedActor(request);
    autoScheduleService.authorizeStaff(actor);

    const { studentId } = await context.params;
    const decodedStudentId = decodeURIComponent(studentId);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body." },
        { status: 400 },
      );
    }

    const parsed = autoApplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = await autoScheduleService.autoApply(
      decodedStudentId,
      parsed.data,
      actor,
    );

    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error) {
    return mapError(error);
  }
}
