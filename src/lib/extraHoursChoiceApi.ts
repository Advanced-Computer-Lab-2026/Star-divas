import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { StudentExtraHoursAccessError, StudentExtraHoursAuthenticationError, StudentExtraHoursDataError } from "@/services/studentExtraHours.service";
import { ExtraHoursChoiceConflictError, ExtraHoursChoiceNotFoundError, type ExtraHoursChoiceService } from "@/services/extraHoursChoice.service";
import type { ExtraHoursActor } from "@/types/studentExtraHours.types";
import { extraHoursChoiceParamsSchema, extraHoursChoiceSchema } from "@/validators/studentExtraHours.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export function createExtraHoursChoiceHandler(getActor: (request: Request) => Promise<ExtraHoursActor | null>, service: ExtraHoursChoiceService) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
    try {
      const actor = await getActor(request);
      if (!actor) throw new StudentExtraHoursAuthenticationError("Sign in to choose your payment option.");
      if (!isSameOriginMutation(request)) return failure("Invalid request origin.", 403);
      if (new URL(request.url).search) return failure("Query parameters are not supported.", 400);
      const { id } = extraHoursChoiceParamsSchema.parse(await context.params);
      let body: unknown;
      try { body = await request.json(); } catch { return failure("Invalid JSON body.", 400); }
      const input = extraHoursChoiceSchema.parse(body);
      return NextResponse.json({ success: true, data: await service.choose(actor, id, input) }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid payment choice.", details: z.flattenError(error) }, { status: 400, headers });
      if (error instanceof StudentExtraHoursAuthenticationError) return failure(error.message, 401);
      if (error instanceof StudentExtraHoursAccessError) return failure(error.message, 403);
      if (error instanceof ExtraHoursChoiceNotFoundError) return failure(error.message, 404);
      if (error instanceof ExtraHoursChoiceConflictError) return failure(error.message, 409);
      if (error instanceof StudentExtraHoursDataError) return failure(error.message, 503);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return failure("We can't save your choice right now. Please try again.", 503);
      console.error("Unable to save extra-hours payment choice:", error);
      return failure("Internal server error", 500);
    }
  };
}
