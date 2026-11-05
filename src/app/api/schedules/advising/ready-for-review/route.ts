// src/app/api/schedules/advising/ready-for-review/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { markReadyForReviewSchema } from "@/validators/scheduleSlot.validator";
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

  console.error("Mark ready for review API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * POST /api/schedules/advising/ready-for-review
 * Requirement 80: Mark an advising student's completed and valid schedule as Ready for Student Review.
 * Validates component completeness, clashes, deadlines, and grants student read-only view access.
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

    const validationResult = markReadyForReviewSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await scheduleSlotAssignmentService.markReadyForReview(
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
