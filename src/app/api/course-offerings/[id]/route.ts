// src/app/api/course-offerings/[id]/route.ts
import { NextResponse } from "next/server";
import {
  offeringIdParamSchema,
  updateCourseOfferingSchema,
} from "@/validators/courseOffering.validator";
import {
  courseOfferingService,
  OfferingNotFoundError,
  OfferingConflictError,
  SlotValidationError,
  OfferingUnpublishBlockedError,
  OfferingDeletionBlockedError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import { getAuthenticatedActor } from "@/lib/auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}
/**
 * GET /api/course-offerings/[id]
 * Requirement 23: View details and all lecture, tutorial, and lab slots of a specific course offering.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const resolvedParams = await context.params;
    const validationResult = offeringIdParamSchema.safeParse(resolvedParams);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Invalid offering ID",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const offering = await courseOfferingService.getOfferingDetails(
      validationResult.data.id,
      await getAuthenticatedActor(request),
    );

    return NextResponse.json(
      {
        success: true,
        data: offering,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof OfferingAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof OfferingReferenceError) return NextResponse.json({ error: error.message }, { status: 422 });
    if (error instanceof OfferingNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Error fetching course offering details:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * PATCH /api/course-offerings/[id]
 * Requirement 25: Update a course offering or its lecture, tutorial or lab slots.
 * Requirement 27: Publish or unpublish course offerings for a term.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseOfferingService.authorizeOfferingManagement(actor);

    const resolvedParams = await context.params;
    const paramValidation = offeringIdParamSchema.safeParse(resolvedParams);
    if (!paramValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid offering ID",
          details: paramValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const bodyValidation = updateCourseOfferingSchema.safeParse(rawBody);
    if (!bodyValidation.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: bodyValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const updated = await courseOfferingService.updateCourseOffering(
      paramValidation.data.id,
      bodyValidation.data,
      actor,
    );

    return NextResponse.json(
      {
        success: true,
        data: updated,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof OfferingAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof OfferingReferenceError) return NextResponse.json({ error: error.message }, { status: 422 });
    if (error instanceof OfferingNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof SlotValidationError || error instanceof OfferingConflictError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof OfferingUnpublishBlockedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    console.error("Error updating course offering:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * DELETE /api/course-offerings/[id]
 * Requirement 26: Delete a course offering or one of its lecture, tutorial or lab slots.
 * If `?slotId=...` query parameter is provided, deletes that specific slot.
 * Otherwise, deletes the entire course offering.
 */
export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseOfferingService.authorizeOfferingManagement(actor);

    const resolvedParams = await context.params;
    const paramValidation = offeringIdParamSchema.safeParse(resolvedParams);
    if (!paramValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid offering ID",
          details: paramValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const slotId = searchParams.get("slotId");

    if (slotId) {
      const updated = await courseOfferingService.deleteSlot(
        paramValidation.data.id,
        slotId,
        actor,
      );
      return NextResponse.json(
        {
          success: true,
          data: updated,
          message: "Slot deleted successfully",
        },
        { status: 200 }
      );
    }

    await courseOfferingService.deleteCourseOffering(paramValidation.data.id, actor);
    return NextResponse.json(
      {
        success: true,
        message: "Course offering deleted successfully",
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof OfferingAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof OfferingNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof SlotValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof OfferingDeletionBlockedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    console.error("Error deleting course offering or slot:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
