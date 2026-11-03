import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import {
  ExtraHoursFinancialRecordAccessError,
  ExtraHoursFinancialRecordAuthenticationError,
  ExtraHoursFinancialRecordCursorError,
  ExtraHoursFinancialRecordDataError,
  type ExtraHoursFinancialRecordService,
} from "@/services/extraHoursFinancialRecord.service";
import type { ExtraHoursFinancialRecordActor } from "@/types/extraHoursFinancialRecord.types";
import { extraHoursFinancialRecordQuerySchema } from "@/validators/extraHoursFinancialRecord.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export function createExtraHoursFinancialRecordHandler(
  getActor: (request: Request) => Promise<ExtraHoursFinancialRecordActor | null>,
  service: ExtraHoursFinancialRecordService,
) {
  return async function GET(request: Request) {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursFinancialRecordAuthenticationError("Sign in to view financial records.");

      const params = new URL(request.url).searchParams;
      if (new Set(params.keys()).size !== [...params.keys()].length) {
        throw new ExtraHoursFinancialRecordCursorError("Query parameters must not be repeated.");
      }
      const query = extraHoursFinancialRecordQuerySchema.parse(Object.fromEntries(params));
      const data = await service.list(actor, query);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: "Invalid financial-record request.", details: z.flattenError(error) },
          { status: 400, headers },
        );
      }
      if (error instanceof ExtraHoursFinancialRecordAuthenticationError) return failure(error.message, 401);
      if (error instanceof ExtraHoursFinancialRecordAccessError) return failure(error.message, 403);
      if (error instanceof ExtraHoursFinancialRecordCursorError) return failure(error.message, 400);
      if (error instanceof ExtraHoursFinancialRecordDataError) return failure(error.message, 503);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
        return failure("We can't reach financial records right now. Please try again.", 503);
      }
      console.error("Unable to load extra-hours financial records:", error);
      return failure("Internal server error", 500);
    }
  };
}
