// src/app/api/schedules/assign-group/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { assignStudentGroupSchema } from "@/validators/scheduleAssignment.validator";
import {
  scheduleAssignmentService,
  AssignmentAuthenticationError,
  AssignmentAuthorizationError,
  AssignmentStudentNotFoundError,
  AssignmentInvalidStudentRoleError,
  AssignmentTemplateNotFoundError,
  AssignmentTemplateNotPublishedError,
  AssignmentSlotCapacityExceededError,
  AssignmentAlreadyInGroupError,
  AssignmentDataError,
} from "@/services/scheduleAssignment.service";

function mapErrorToResponse(error: unknown) {
  if (error instanceof AssignmentAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof AssignmentAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof AssignmentStudentNotFoundError || error instanceof AssignmentTemplateNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof AssignmentInvalidStudentRoleError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (
    error instanceof AssignmentTemplateNotPublishedError ||
    error instanceof AssignmentSlotCapacityExceededError ||
    error instanceof AssignmentAlreadyInGroupError
  ) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof AssignmentDataError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  console.error("Schedule assignment API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * POST /api/schedules/assign-group
 * Requirement 30: Coordinator assign or reassign normal students to a standard schedule group.
 * A student's processed schedule is created from the assigned group's published template.
 */
export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    scheduleAssignmentService.authorizeAssignment(actor);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body" },
        { status: 400 }
      );
    }

    const validationResult = assignStudentGroupSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await scheduleAssignmentService.assignStudentToGroup(
      validationResult.data,
      actor
    );

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
