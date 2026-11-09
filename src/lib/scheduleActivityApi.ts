/**
 * File overview: HTTP layer for requirements 123–126 (list and export of the
 * schedule activity history).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import {
  ScheduleActivityAccessError,
  ScheduleActivityAuthenticationError,
  ScheduleActivityExportLimitError,
  type ScheduleActivityService,
} from "@/services/scheduleActivity.service";
import type { ScheduleActivityActor } from "@/types/scheduleActivity.types";
import { scheduleActivityExportSchema, scheduleActivityQuerySchema } from "@/validators/scheduleActivity.validator";

type GetActor = (request: Request) => Promise<ScheduleActivityActor | null>;

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function params(request: Request): Record<string, string> {
  const search = new URL(request.url).searchParams;
  if (new Set(search.keys()).size !== [...search.keys()].length) {
    throw new z.ZodError([{ code: "custom", path: [], message: "Query parameters must not be repeated.", input: undefined }]);
  }
  return Object.fromEntries(search);
}

function failure(error: unknown) {
  const fail = (message: string, status: number, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ error: message, ...extra }, { status, headers });
  if (error instanceof z.ZodError) {
    return fail("Invalid schedule activity request.", 400, { details: z.flattenError(error) });
  }
  if (error instanceof ScheduleActivityAuthenticationError) return fail(error.message, 401);
  if (error instanceof ScheduleActivityAccessError) return fail(error.message, 403);
  if (error instanceof ScheduleActivityExportLimitError) return fail(error.message, 422);
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
    return fail("We can't reach the university records right now. Please try again.", 503);
  }
  console.error("Schedule activity request failed:", error);
  return fail("Internal server error", 500);
}

export function createScheduleActivityHandlers(getActor: GetActor, service: ScheduleActivityService) {
  return {
    /** GET /api/schedule-activity */
    async list(request: Request) {
      try {
        // Authorize before validating, so signed-out callers learn nothing about the query rules.
        const actor = await getActor(request);
        if (!actor) throw new ScheduleActivityAuthenticationError("Sign in to view the schedule activity history.");
        const query = scheduleActivityQuerySchema.parse(params(request));
        return NextResponse.json({ success: true, data: await service.list(actor, query) }, { headers });
      } catch (error) {
        return failure(error);
      }
    },

    /** GET /api/schedule-activity/export?format=csv|pdf */
    async export(request: Request) {
      try {
        const actor = await getActor(request);
        if (!actor) throw new ScheduleActivityAuthenticationError("Sign in to export the schedule activity history.");
        const { format, ...filters } = scheduleActivityExportSchema.parse(params(request));
        const file = await service.export(actor, filters, format);
        const body = typeof file.body === "string" ? file.body : new Blob([file.body as BlobPart], { type: file.contentType });
        return new NextResponse(body, {
          headers: {
            ...headers,
            "Content-Type": file.contentType,
            "Content-Disposition": `attachment; filename="${file.filename}"`,
            "X-Content-Type-Options": "nosniff",
          },
        });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
