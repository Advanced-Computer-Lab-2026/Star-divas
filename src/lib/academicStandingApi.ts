/** HTTP layer for requirement 118 (academic standing records and probation warnings). */
import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  StandingAccessError, StandingAuthenticationError, StandingNotFoundError, StandingValidationError,
  type AcademicStandingService,
} from "@/services/academicStanding.service";
import type { StandingActor } from "@/types/academicStanding.types";
import { recordStandingSchema, standingStudentIdSchema } from "@/validators/academicStanding.validator";

type GetActor = (request: Request) => Promise<StandingActor | null>;
type Context = { params: Promise<{ studentId: string }> };
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function failure(error: unknown) {
  const fail = (message: string, status: number, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ error: message, ...extra }, { status, headers });
  if (error instanceof z.ZodError) return fail("Invalid academic standing request.", 400, { details: z.flattenError(error) });
  if (error instanceof SyntaxError) return fail("Invalid academic standing request.", 400);
  if (error instanceof StandingAuthenticationError) return fail(error.message, 401);
  if (error instanceof StandingAccessError) return fail(error.message, 403);
  if (error instanceof StandingNotFoundError) return fail(error.message, 404);
  if (error instanceof StandingValidationError) return fail(error.message, 422);
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
    return fail("We can't reach the university records right now. Please try again.", 503);
  }
  console.error("Academic standing request failed:", error);
  return fail("Internal server error", 500);
}

export function createAcademicStandingHandlers(getActor: GetActor, service: AcademicStandingService) {
  return {
    async GET(request: Request, context: Context) {
      try {
        const actor = await getActor(request);
        if (!actor) throw new StandingAuthenticationError("Sign in to view academic standing.");
        const studentId = standingStudentIdSchema.parse((await context.params).studentId);
        return NextResponse.json({ success: true, data: await service.overview(actor, studentId) }, { headers });
      } catch (error) {
        return failure(error);
      }
    },
    async POST(request: Request, context: Context) {
      try {
        if (!isSameOriginMutation(request)) throw new StandingAccessError("Cross-site requests are not allowed.");
        const actor = await getActor(request);
        if (!actor) throw new StandingAuthenticationError("Sign in to record academic standing.");
        const studentId = standingStudentIdSchema.parse((await context.params).studentId);
        const input = recordStandingSchema.parse(await request.json());
        return NextResponse.json({ success: true, data: await service.record(actor, studentId, input) }, { headers });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
