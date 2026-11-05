// src/app/api/schedules/advising/reopen/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { reopenScheduleSchema } from "@/validators/scheduleSlot.validator";
import {
  scheduleSlotAssignmentService,
  SlotAssignmentAuthenticationError,
  SlotAssignmentAuthorizationError,
  SlotAssignmentNotFoundError,
  SlotAssignmentStudentRoleError,
  SlotAssignmentDeadlineError,
  SlotAssignmentValidationError,
  SlotAssignmentConflictError,
  SlotAssignmentClashError,
  SlotAssignmentCapacityError,
} from "@/services/scheduleSlotAssignment.service";

function mapErrorToResponse(error: unknown) {
  if (error instanceof SlotAssignmentAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof SlotAssignmentAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof SlotAssignmentNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (
    error instanceof SlotAssignmentStudentRoleError ||
    error instanceof SlotAssignmentDeadlineError ||
    error instanceof SlotAssignmentValidationError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (
    error instanceof SlotAssignmentConflictError ||
    error instanceof SlotAssignmentClashError ||
    error instanceof SlotAssignmentCapacityError
  ) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  console.error("Reopen schedule API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * POST /api/schedules/advising/reopen
 * Requirement 82: Reopen a processed advising schedule with a required reason.
 * Reopening returns the schedule to Reopened/Draft status and hides it from the student
 * until completed, validated, and marked Ready for Student Review again.
 */
export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    scheduleSlotAssignmentService.authorizeStaff(actor);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body" },
        { status: 400 }
      );
    }

    const validationResult = reopenScheduleSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await scheduleSlotAssignmentService.reopenSchedule(
      actor,
      validationResult.data
    );

    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      { status: 200 }
    );
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
