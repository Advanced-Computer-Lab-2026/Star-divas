/**
 * File overview: Implements the weekly schedule HTTP boundary by resolving the
 * viewer, validating input, calling the service, and mapping errors to responses.
 */
import { NextResponse } from "next/server";
import { scheduleQuerySchema } from "@/validators/schedule.validator";
import {
  ScheduleAccessError,
  ScheduleDataError,
  ScheduleService,
  ScheduleTermError,
  ScheduleUnavailableError,
} from "@/services/schedule.service";
import type { ScheduleViewer } from "@/types/schedule.types";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

/** Dependency injection keeps HTTP authorization testable without fake production identities. */
export function createWeeklyScheduleHandler(
  getViewer: (request: Request) => Promise<ScheduleViewer | null>,
  service: ScheduleService,
) {
  return async function GET(request: Request) {
    try {
      const viewer = await getViewer(request);
      if (!viewer) return NextResponse.json({ error: "Sign in to view your schedule." }, { status: 401, headers });
      const params = new URL(request.url).searchParams;
      const query = scheduleQuerySchema.safeParse(Object.fromEntries(params));
      if (!query.success || [...params.keys()].some((key) => params.getAll(key).length > 1)) {
        return NextResponse.json({ error: "Invalid schedule query." }, { status: 400, headers });
      }
      const data = await service.getWeeklySchedule(viewer, query.data);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof ScheduleAccessError) {
        return NextResponse.json({ error: error.message }, { status: 403, headers });
      }
      if (error instanceof ScheduleUnavailableError) {
        return NextResponse.json({ error: error.message }, { status: 404, headers });
      }
      if (error instanceof ScheduleTermError) {
        return NextResponse.json(
          { error: error.message, details: { terms: error.terms } },
          { status: 409, headers },
        );
      }
      if (error instanceof ScheduleDataError) {
        return NextResponse.json({ error: error.message }, { status: 409, headers });
      }
      console.error("Unable to read weekly schedule:", error);
      return NextResponse.json({ error: "Internal server error" }, { status: 500, headers });
    }
  };
}
