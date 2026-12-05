import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  OfficeHoursAccessError, OfficeHoursConflict, OfficeHoursInputError, OfficeHoursNotFound,
} from "@/services/officeHours.errors";
import type { OfficeHoursService } from "@/services/officeHours.service";
import type { OfficeHoursActor } from "@/types/officeHours.types";
import {
  officeHoursQuerySchema, officeHoursSlotSchema, publishOfficeHoursSchema, updateAppointmentSchema,
} from "@/validators/officeHours.validator";

type ActorResolver = (request: Request) => Promise<OfficeHoursActor | null>;

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const errorResponse = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

function termFilter(request: Request) {
  const search = new URL(request.url).searchParams;
  if (search.getAll("termId").length > 1) throw new OfficeHoursInputError("Do not repeat the term filter.");
  return officeHoursQuerySchema.parse(Object.fromEntries(search)).termId;
}

async function json(request: Request): Promise<unknown> {
  try { return await request.json(); } catch { throw new OfficeHoursInputError("A valid JSON request body is required."); }
}

export function createOfficeHoursHandlers(getActor: ActorResolver, service: OfficeHoursService) {
  function handler(run: (request: Request, actor: OfficeHoursActor) => Promise<unknown>, success = 200) {
    return async (request: Request): Promise<Response> => {
      try {
        const actor = await getActor(request);
        if (!actor) return errorResponse("Sign in to use office hours.", 401);
        if (request.method !== "GET" && !isSameOriginMutation(request)) {
          return errorResponse("This action must come from the advising app.", 403);
        }
        return NextResponse.json({ success: true, data: await run(request, actor) }, { status: success, headers });
      } catch (error) {
        if (error instanceof z.ZodError) {
          return NextResponse.json({ error: "Invalid office-hours request.", details: z.flattenError(error) }, { status: 400, headers });
        }
        if (error instanceof OfficeHoursInputError) return errorResponse(error.message, 400);
        if (error instanceof OfficeHoursAccessError) return errorResponse(error.message, 403);
        if (error instanceof OfficeHoursNotFound) return errorResponse(error.message, 404);
        if (error instanceof OfficeHoursConflict) return errorResponse(error.message, 409);
        if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
          return errorResponse("University records are temporarily unavailable. Try again shortly.", 503);
        }
        // Avoid logging request bodies or raw MongoDB errors (which can contain identifiers).
        console.error("Office-hours request failed.", error instanceof Error ? error.name : "Unexpected error");
        return errorResponse("Unable to complete the office-hours request.", 500);
      }
    };
  }

  return {
    availability: handler((request, actor) => service.availability(actor, termFilter(request))),
    publish: handler(async (request, actor) => service.publish(actor, publishOfficeHoursSchema.parse(await json(request))), 201),
    withdraw: handler(async (request, actor) => service.withdraw(actor, officeHoursSlotSchema.parse(await json(request)).slotId)),
    appointments: handler((request, actor) => service.appointments(actor, termFilter(request))),
    book: handler(async (request, actor) => service.book(actor, officeHoursSlotSchema.parse(await json(request)).slotId), 201),
    update: handler(async (request, actor) => service.update(actor, updateAppointmentSchema.parse(await json(request)))),
  };
}
