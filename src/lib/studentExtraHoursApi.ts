import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { StudentExtraHoursAccessError, StudentExtraHoursAuthenticationError, StudentExtraHoursCursorError,
  StudentExtraHoursDataError, type StudentExtraHoursService } from "@/services/studentExtraHours.service";
import type { ExtraHoursActor } from "@/types/studentExtraHours.types";
import { studentExtraHoursQuerySchema } from "@/validators/studentExtraHours.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export function createStudentExtraHoursHandler(getActor: (request: Request) => Promise<ExtraHoursActor | null>, service: StudentExtraHoursService) {
  return async function GET(request: Request) {
    const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
    try {
      const actor = await getActor(request);
      if (!actor) throw new StudentExtraHoursAuthenticationError("Sign in to view your extra-hours requests.");
      const params = new URL(request.url).searchParams;
      if (new Set(params.keys()).size !== [...params.keys()].length) throw new StudentExtraHoursCursorError("Query parameters must not be repeated.");
      const query = studentExtraHoursQuerySchema.parse(Object.fromEntries(params));
      return NextResponse.json({ success: true, data: await service.list(actor, query) }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid extra-hours request.", details: z.flattenError(error) }, { status: 400, headers });
      if (error instanceof StudentExtraHoursAuthenticationError) return failure(error.message, 401);
      if (error instanceof StudentExtraHoursAccessError) return failure(error.message, 403);
      if (error instanceof StudentExtraHoursCursorError) return failure(error.message, 400);
      if (error instanceof StudentExtraHoursDataError) return failure(error.message, 503);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return failure("We can't reach your extra-hours requests right now. Please try again.", 503);
      console.error("Unable to load extra-hours requests:", error);
      return failure("Internal server error", 500);
    }
  };
}
