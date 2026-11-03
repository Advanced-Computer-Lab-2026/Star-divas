import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  ExtraHoursFinancialReversalAccessError,
  ExtraHoursFinancialReversalAuthenticationError,
  ExtraHoursFinancialReversalConflictError,
  ExtraHoursFinancialReversalDataError,
  ExtraHoursFinancialReversalNotFoundError,
  type ExtraHoursFinancialReversalService,
} from "@/services/extraHoursFinancialReversal.service";
import type { ExtraHoursFinancialReversalActor } from "@/types/extraHoursFinancialReversal.types";
import {
  extraHoursFinancialRecordIdSchema,
  reverseExtraHoursFinancialRecordSchema,
} from "@/validators/extraHoursFinancialReversal.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export function createExtraHoursFinancialReversalHandler(
  getActor: (request: Request) => Promise<ExtraHoursFinancialReversalActor | null>,
  service: ExtraHoursFinancialReversalService,
) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
      if (!isSameOriginMutation(request)) {
        return failure("A same-origin request is required.", 403);
      }
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursFinancialReversalAuthenticationError("Sign in to manage financial records.");
      if (actor.accountStatus !== "active") {
        throw new ExtraHoursFinancialReversalAuthenticationError("Sign in to manage financial records.");
      }
      if (actor.role !== "coordinator" && actor.role !== "administrator") {
        throw new ExtraHoursFinancialReversalAccessError("You cannot reverse extra-hours financial records.");
      }
      const params = await context.params;
      const parsedId = extraHoursFinancialRecordIdSchema.safeParse(params.id);
      if (!parsedId.success) {
        return NextResponse.json(
          { error: "Invalid financial-record ID.", details: z.flattenError(parsedId.error) },
          { status: 400, headers },
        );
      }
      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return failure("Provide a valid reversal reason.", 400);
      }
      const parsedBody = reverseExtraHoursFinancialRecordSchema.safeParse(rawBody);
      if (!parsedBody.success) {
        return NextResponse.json(
          { error: "A reversal reason is required.", details: z.flattenError(parsedBody.error) },
          { status: 400, headers },
        );
      }
      const data = await service.reverse(actor, parsedId.data, parsedBody.data);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof ExtraHoursFinancialReversalAuthenticationError) return failure(error.message, 401);
      if (error instanceof ExtraHoursFinancialReversalAccessError) return failure(error.message, 403);
      if (error instanceof ExtraHoursFinancialReversalNotFoundError) return failure(error.message, 404);
      if (error instanceof ExtraHoursFinancialReversalConflictError) return failure(error.message, 409);
      if (error instanceof ExtraHoursFinancialReversalDataError) return failure(error.message, 503);
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: "A reversal reason is required.", details: z.flattenError(error) },
          { status: 400, headers },
        );
      }
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
        return failure("We can't reach financial records right now. Please try again.", 503);
      }
      console.error("Unable to reverse extra-hours financial record:", error);
      return failure("Internal server error", 500);
    }
  };
}
