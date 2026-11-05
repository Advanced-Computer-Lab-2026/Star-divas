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
import { createExtraHoursFinancialRecordsCsv } from "@/utils/extraHoursFinancialRecordExport.utils";
import { createExtraHoursFinancialRecordsPdf } from "@/utils/extraHoursFinancialRecordsPdf";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const formatSchema = z.enum(["csv", "pdf"]);

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export function createExtraHoursFinancialRecordExportHandler(
  getActor: (request: Request) => Promise<ExtraHoursFinancialRecordActor | null>,
  service: ExtraHoursFinancialRecordService,
) {
  return async function GET(request: Request) {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursFinancialRecordAuthenticationError("Sign in to export financial records.");

      const params = new URL(request.url).searchParams;
      const keys = [...params.keys()];
      if (new Set(keys).size !== keys.length) {
        throw new ExtraHoursFinancialRecordCursorError("Query parameters must not be repeated.");
      }

      const format = formatSchema.safeParse(params.get("format"));
      if (!format.success) return failure("Choose CSV or PDF export format.", 400);
      if (params.has("cursor") || params.has("limit")) {
        return failure("Export uses all matching records and does not accept pagination parameters.", 400);
      }

      const queryParams = new URLSearchParams(params);
      queryParams.delete("format");
      const parsedQuery = extraHoursFinancialRecordQuerySchema.safeParse(Object.fromEntries(queryParams));
      if (!parsedQuery.success) {
        return NextResponse.json(
          { error: "Invalid financial-record export request.", details: z.flattenError(parsedQuery.error) },
          { status: 400, headers },
        );
      }

      const { search, fromDate, toDate, settlementOption, status } = parsedQuery.data;
      const records = await service.listAll(actor, {
        ...(search ? { search } : {}),
        ...(fromDate ? { fromDate } : {}),
        ...(toDate ? { toDate } : {}),
        ...(settlementOption ? { settlementOption } : {}),
        ...(status ? { status } : {}),
      });

      if (format.data === "csv") {
        return new Response(createExtraHoursFinancialRecordsCsv(records), {
          status: 200,
          headers: {
            ...headers,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="extra-hours-financial-records.csv"',
          },
        });
      }

      const pdf = await createExtraHoursFinancialRecordsPdf(records);
      return new Response(Buffer.from(pdf), {
        status: 200,
        headers: {
          ...headers,
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="extra-hours-financial-records.pdf"',
        },
      });
    } catch (error) {
      if (error instanceof ExtraHoursFinancialRecordAuthenticationError) return failure(error.message, 401);
      if (error instanceof ExtraHoursFinancialRecordAccessError) return failure(error.message, 403);
      if (error instanceof ExtraHoursFinancialRecordCursorError) return failure(error.message, 400);
      if (error instanceof ExtraHoursFinancialRecordDataError) return failure(error.message, 503);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
        return failure("We can't reach financial records right now. Please try again.", 503);
      }
      console.error("Unable to export extra-hours financial records:", error);
      return failure("Internal server error", 500);
    }
  };
}
