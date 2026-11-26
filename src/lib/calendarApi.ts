/**
 * File overview: HTTP layer for requirement 116. Maps the calendar service to
 * the OAuth redirect routes and the JSON status, sync and disconnect routes.
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CALENDAR_OAUTH_STATE_COOKIE } from "@/constants";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  CalendarAccessError,
  CalendarAuthenticationError,
  CalendarConfigurationError,
  CalendarNotConnectedError,
  CalendarOAuthError,
  CalendarProviderError,
  CalendarReconnectRequiredError,
  CalendarScheduleUnavailableError,
  CalendarTermChoiceError,
} from "@/services/calendar.errors";
import type { CalendarSyncService } from "@/services/calendar.service";
import type { CalendarActor } from "@/types/calendar.types";
import { calendarCallbackSchema, calendarSyncSchema } from "@/validators/calendar.validator";

type GetActor = (request: Request) => Promise<CalendarActor | null>;

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
// The Calendar sync card lives on the student's own profile page.
const RETURN_PATH = "/profile";
const CALLBACK_PATH = "/api/calendar/google/callback";
const STATE_COOKIE_PATH = "/api/calendar/google";

/** Result codes shown by the profile page after the OAuth round trip. */
export type CalendarConnectOutcome =
  | "connected" | "denied" | "invalid_state" | "not_configured" | "forbidden" | "failed";

function redirectUri(request: Request): string {
  return process.env.GOOGLE_REDIRECT_URI?.trim() || new URL(CALLBACK_PATH, request.url).toString();
}

function backToSchedule(request: Request, outcome: CalendarConnectOutcome) {
  const url = new URL(RETURN_PATH, request.url);
  url.searchParams.set("calendar", outcome);
  const response = NextResponse.redirect(url, { headers });
  response.cookies.set(CALENDAR_OAUTH_STATE_COOKIE, "", { path: STATE_COOKIE_PATH, maxAge: 0 });
  return response;
}

function sameState(expected: string | undefined, received: string | undefined): boolean {
  if (!expected || !received) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}

function outcomeFor(error: unknown): CalendarConnectOutcome {
  if (error instanceof CalendarConfigurationError) return "not_configured";
  if (error instanceof CalendarAccessError) return "forbidden";
  if (error instanceof CalendarOAuthError) return "denied";
  if (!(error instanceof CalendarProviderError)) console.error("Calendar connection failed:", error);
  return "failed";
}

function jsonFailure(error: unknown) {
  const fail = (message: string, status: number, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ error: message, ...extra }, { status, headers });
  if (error instanceof z.ZodError) {
    return fail("Invalid calendar request.", 400, { details: z.flattenError(error) });
  }
  if (error instanceof CalendarAuthenticationError) return fail(error.message, 401);
  if (error instanceof CalendarAccessError) return fail(error.message, 403);
  if (error instanceof CalendarConfigurationError) return fail(error.message, 503, { code: "not_configured" });
  if (error instanceof CalendarNotConnectedError) return fail(error.message, 409, { code: "not_connected" });
  if (error instanceof CalendarReconnectRequiredError) return fail(error.message, 409, { code: "reconnect_required" });
  if (error instanceof CalendarScheduleUnavailableError) return fail(error.message, 409, { code: "schedule_unavailable" });
  if (error instanceof CalendarTermChoiceError) return fail(error.message, 409, { code: "term_choice", terms: error.terms });
  if (error instanceof CalendarOAuthError) return fail(error.message, 400);
  if (error instanceof CalendarProviderError) return fail(error.message, 502);
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
    return fail("We can't reach the university records right now. Please try again.", 503);
  }
  console.error("Calendar request failed:", error);
  return fail("Internal server error", 500);
}

export function createCalendarHandlers(getActor: GetActor, service: CalendarSyncService) {
  return {
    /** GET /api/calendar/google */
    async status(request: Request) {
      try {
        return NextResponse.json({ success: true, data: await service.getStatus(await getActor(request)) }, { headers });
      } catch (error) {
        return jsonFailure(error);
      }
    },

    /** POST /api/calendar/google/sync */
    async sync(request: Request) {
      try {
        if (!isSameOriginMutation(request)) throw new CalendarAccessError("This request must come from the GUC Advising site.");
        const actor = await getActor(request);
        if (!actor) throw new CalendarAuthenticationError("Sign in to sync your calendar.");
        const body = calendarSyncSchema.parse(await request.json().catch(() => ({})));
        return NextResponse.json({ success: true, data: await service.sync(actor, body.termId ?? null) }, { headers });
      } catch (error) {
        return jsonFailure(error);
      }
    },

    /** DELETE /api/calendar/google */
    async disconnect(request: Request) {
      try {
        if (!isSameOriginMutation(request)) throw new CalendarAccessError("This request must come from the GUC Advising site.");
        return NextResponse.json({ success: true, data: await service.disconnect(await getActor(request)) }, { headers });
      } catch (error) {
        return jsonFailure(error);
      }
    },

    /** GET /api/calendar/google/connect: sends the student to Google's consent screen. */
    async connect(request: NextRequest) {
      try {
        const actor = await getActor(request);
        if (!actor) return NextResponse.redirect(new URL("/login", request.url), { headers });
        const { url, state } = service.beginConnect(actor, redirectUri(request));
        const response = NextResponse.redirect(url, { headers });
        response.cookies.set(CALENDAR_OAUTH_STATE_COOKIE, state, {
          httpOnly: true,
          // Lax so the cookie returns on Google's top-level redirect back to us.
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: STATE_COOKIE_PATH,
          maxAge: 10 * 60,
        });
        return response;
      } catch (error) {
        return backToSchedule(request, outcomeFor(error));
      }
    },

    /** GET /api/calendar/google/callback: Google returns here with a one-time code. */
    async callback(request: NextRequest) {
      try {
        const query = calendarCallbackSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
        if (!query.success) return backToSchedule(request, "failed");
        if (!sameState(request.cookies.get(CALENDAR_OAUTH_STATE_COOKIE)?.value, query.data.state)) {
          return backToSchedule(request, "invalid_state");
        }
        if (query.data.error || !query.data.code) return backToSchedule(request, "denied");
        const actor = await getActor(request);
        if (!actor) return NextResponse.redirect(new URL("/login", request.url), { headers });
        await service.completeConnect(actor, query.data.code, redirectUri(request));
        return backToSchedule(request, "connected");
      } catch (error) {
        return backToSchedule(request, outcomeFor(error));
      }
    },
  };
}
