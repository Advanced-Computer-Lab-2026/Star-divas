import { NextResponse } from "next/server";
import { z } from "zod";
import type { IUserDocument } from "@/models/User";
import { getAuthenticatedActor } from "@/lib/auth";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { ProfessorReviewError } from "@/services/professorReview.service";

const headers = { "Cache-Control": "private, no-store" };

export function reviewQuery(request: Request) {
  return Object.fromEntries(new URL(request.url).searchParams);
}

export async function reviewBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ProfessorReviewError("Request body must be valid JSON.", 400);
  }
}

export async function reviewResponse(
  request: Request,
  action: (actor: IUserDocument | null) => Promise<unknown>,
  status = 200,
) {
  try {
    if (request.method !== "GET" && !isSameOriginMutation(request)) {
      throw new ProfessorReviewError("This request must come from the advising app.", 403);
    }
    const actor = await getAuthenticatedActor(request);
    if (!actor) throw new ProfessorReviewError("Sign in to view lecture reviews.", 401);
    return NextResponse.json({ success: true, data: await action(actor) }, { status, headers });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Check the submitted values.", details: z.flattenError(error) }, { status: 400, headers });
    }
    if (error instanceof ProfessorReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers });
    }
    if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
      return NextResponse.json({ error: "Lecture reviews are temporarily unavailable." }, { status: 503, headers });
    }
    // Mongo errors can contain indexed values and write payloads, so log only the error kind.
    console.error("Lecture reviews request failed", error instanceof Error ? error.name : typeof error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500, headers });
  }
}
