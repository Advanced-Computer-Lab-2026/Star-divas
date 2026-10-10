import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  TermAuthenticationError,
  TermAuthorizationError,
  TermConflictError,
  TermDateRangeError,
  termService,
} from "@/services/term.service";
import { createTermSchema } from "@/validators/term.validator";

export const runtime = "nodejs";

function termErrorResponse(error: unknown): NextResponse {
  if (error instanceof TermAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof TermAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof TermConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof TermDateRangeError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  console.error("Academic term API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    const data = await termService.listTerms(actor);
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return termErrorResponse(error);
  }
}

export async function POST(request: Request) {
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

    const parsed = createTermSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = await termService.createTerm(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    return termErrorResponse(error);
  }
}
