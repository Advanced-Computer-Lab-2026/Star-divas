// src/app/api/course-offerings/route.ts
import { NextResponse } from "next/server";
import {
  createCourseOfferingSchema,
  getCourseOfferingsQuerySchema,
} from "@/validators/courseOffering.validator";
import {
  courseOfferingService,
  OfferingConflictError,
  SlotValidationError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import { getAuthenticatedActor } from "@/lib/auth";

/**
 * POST /api/course-offerings
 * Requirement 22: Create a course offering and its lecture, tutorial, and lab slots.
 */
export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseOfferingService.authorizeOfferingManagement(actor);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body" },
        { status: 400 }
      );
    }

    const validationResult = createCourseOfferingSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const createdOffering = await courseOfferingService.createCourseOffering(validationResult.data, actor);

    return NextResponse.json(
      {
        success: true,
        data: createdOffering,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof SlotValidationError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof OfferingAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof OfferingAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof OfferingReferenceError) return NextResponse.json({ error: error.message }, { status: 422 });

    console.error("Error creating course offering:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * GET /api/course-offerings?term=<termId>&isPublished=<true|false>
 * Requirement 23: View course offerings for an academic term.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const term = searchParams.get("term") ?? undefined;
    const isPublished = searchParams.get("isPublished") ?? undefined;

    const validationResult = getCourseOfferingsQuerySchema.safeParse({
      term,
      isPublished,
    });

    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const offerings = await courseOfferingService.getOfferingsByTerm(
      validationResult.data.term,
      validationResult.data.isPublished,
      await getAuthenticatedActor(request),
    );

    return NextResponse.json(
      {
        success: true,
        count: offerings.length,
        data: offerings,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof OfferingAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    console.error("Error fetching course offerings:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
