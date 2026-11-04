// src/app/api/course-offerings/[id]/slots/route.ts
import { NextResponse } from "next/server";
import {
  courseSlotsParamSchema,
  courseSlotsFilterQuerySchema,
} from "@/validators/courseOffering.validator";
import {
  courseOfferingService,
  OfferingNotFoundError,
  SlotValidationError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import { getAuthenticatedActor } from "@/lib/auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/course-offerings/[id]/slots?type=<lecture|tutorial|lab>&availableOnly=<true|false>
 * Requirement 75: Select a chosen course offering and view its available lecture, tutorial,
 * and lab slots with remaining capacities.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    const resolvedParams = await context.params;
    const paramValidation = courseSlotsParamSchema.safeParse(resolvedParams);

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
    const typeParam = searchParams.get("type") ?? undefined;
    const availableOnlyParam = searchParams.get("availableOnly") ?? undefined;

    const queryValidation = courseSlotsFilterQuerySchema.safeParse({
      type: typeParam,
      availableOnly: availableOnlyParam,
    });

    if (!queryValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid query parameters",
          details: queryValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = await courseOfferingService.getCourseSlotsWithRemainingCapacity(
      {
        offeringId: paramValidation.data.id,
        type: queryValidation.data.type,
        availableOnly: queryValidation.data.availableOnly,
      },
      actor
    );

    return NextResponse.json(
      {
        success: true,
        data,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof OfferingAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof OfferingNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof SlotValidationError || error instanceof OfferingReferenceError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }

    console.error("Error fetching course slots with capacity:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
