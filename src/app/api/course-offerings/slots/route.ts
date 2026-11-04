// src/app/api/course-offerings/slots/route.ts
import { NextResponse } from "next/server";
import { getCourseSlotsCapacityQuerySchema } from "@/validators/courseOffering.validator";
import {
  courseOfferingService,
  OfferingNotFoundError,
  SlotValidationError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import { getAuthenticatedActor } from "@/lib/auth";

/**
 * GET /api/course-offerings/slots?termId=<termId>&courseCode=<courseCode>&type=<type>&availableOnly=<true|false>
 * OR
 * GET /api/course-offerings/slots?offeringId=<offeringId>&type=<type>&availableOnly=<true|false>
 *
 * Requirement 75: Select a chosen course and view its available lecture, tutorial,
 * and lab slots with remaining capacities.
 */
export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);

    const { searchParams } = new URL(request.url);
    const offeringId = searchParams.get("offeringId") ?? undefined;
    const termId = searchParams.get("termId") ?? undefined;
    const courseCode = searchParams.get("courseCode") ?? undefined;
    const type = searchParams.get("type") ?? undefined;
    const availableOnly = searchParams.get("availableOnly") ?? undefined;

    const queryValidation = getCourseSlotsCapacityQuerySchema.safeParse({
      offeringId,
      termId,
      courseCode,
      type,
      availableOnly,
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
        offeringId: queryValidation.data.offeringId,
        termId: queryValidation.data.termId,
        courseCode: queryValidation.data.courseCode,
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
