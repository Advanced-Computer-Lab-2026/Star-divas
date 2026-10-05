// src/app/api/course-offerings/[id]/route.ts
import { NextResponse } from "next/server";
import { offeringIdParamSchema } from "@/validators/courseOffering.validator";
import {
  courseOfferingService,
  OfferingNotFoundError,
} from "@/services/courseOffering.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/course-offerings/[id]
 * Requirement 23: View details and all lecture, tutorial, and lab slots of a specific course offering.
 */
export async function GET(_request: Request, context: RouteContext) {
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
      validationResult.data.id
    );

    return NextResponse.json(
      {
        success: true,
        data: offering,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof OfferingNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
