import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  courseOfferingService,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingConflictError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import { duplicateOfferingsSchema } from "@/validators/courseOffering.validator";

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseOfferingService.authorizeOfferingManagement(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = duplicateOfferingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const data = await courseOfferingService.duplicateOfferings(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (error instanceof OfferingAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof OfferingAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof OfferingReferenceError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof OfferingConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Error duplicating course offerings:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
