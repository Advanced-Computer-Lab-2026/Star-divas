import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  TermAuthenticationError,
  TermAuthorizationError,
  TermConflictError,
  TermDateRangeError,
  TermNotFoundError,
  termService,
} from "@/services/term.service";
import { updateTermDatesSchema } from "@/validators/term.validator";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    termService.authorizeTermManagement(actor);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const params = await context.params;
    const input = updateTermDatesSchema.safeParse(body);
    if (!input.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: input.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = await termService.updateTermDates(
      params.id,
      input.data,
      actor
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof TermAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof TermAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof TermNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof TermConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof TermDateRangeError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }

    console.error("Academic term update API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
