import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { ExtraHoursHistoryError, type ExtraHoursHistoryService } from "@/services/extraHoursHistory.service";
import type { HistoryActor } from "@/types/extraHoursHistory.types";
import { extraHoursHistoryParamsSchema, extraHoursHistoryQuerySchema, extraHoursHistoryRecordsQuerySchema } from "@/validators/extraHoursHistory.validator";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
type HistoryListHandler = (request: Request) => Promise<NextResponse>;
type HistoryDetailContext = { params: Promise<{ id: string }> };
type HistoryDetailHandler = (request: Request, context: HistoryDetailContext) => Promise<NextResponse>;

export function createExtraHoursHistoryHandler(
  getActor: (request: Request) => Promise<HistoryActor | null>,
  service: ExtraHoursHistoryService,
  detail: true,
): HistoryDetailHandler;
export function createExtraHoursHistoryHandler(
  getActor: (request: Request) => Promise<HistoryActor | null>,
  service: ExtraHoursHistoryService,
  detail?: false,
): HistoryListHandler;
export function createExtraHoursHistoryHandler(
  getActor: (request: Request) => Promise<HistoryActor | null>,
  service: ExtraHoursHistoryService,
  detail = false,
): HistoryListHandler | HistoryDetailHandler {
  const handle = async (request: Request, context?: HistoryDetailContext) => {
    const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursHistoryError("authentication", "Sign in to view extra-hours history.");
      const params = new URL(request.url).searchParams;
      if ([...params.keys()].some(key => params.getAll(key).length !== 1)) return failure("Repeated query parameters are not supported.", 400);
      const query = Object.fromEntries(params);
      const data = detail ? await service.detail(actor, extraHoursHistoryParamsSchema.parse(await context?.params).id,
        extraHoursHistoryRecordsQuerySchema.parse(query)) : await service.list(actor, extraHoursHistoryQuerySchema.parse(query));
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid history request.", details: z.flattenError(error) }, { status: 400, headers });
      if (error instanceof ExtraHoursHistoryError) return failure(error.message, { authentication: 401, access: 403, input: 400, notFound: 404, unavailable: 503 }[error.code]);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return failure("Request history storage is unavailable. Try again.", 503);
      console.error("Extra-hours history failed unexpectedly.");
      return failure("Internal server error", 500);
    }
  };

  return detail
    ? (handle as HistoryDetailHandler)
    : ((request: Request) => handle(request));
}
