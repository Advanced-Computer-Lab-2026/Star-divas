// src/app/api/schedules/advising/remove-slot/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { removeAssignedSlotSchema } from "@/validators/scheduleSlot.validator";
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

  console.error("Remove assigned slot API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * POST /api/schedules/advising/remove-slot
 * Requirement 78: Remove an advising student's assigned lecture, tutorial or lab slot.
 * Atomically releases the seat back to the course offering and updates the schedule.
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

    const validationResult = removeAssignedSlotSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await scheduleSlotAssignmentService.removeAssignedSlot(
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
