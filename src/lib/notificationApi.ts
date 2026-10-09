import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import {
  NotificationAuthenticationError, NotificationCursorError, NotificationNotFoundError,
  type NotificationService,
} from "@/services/notification.service";
import type { NotificationActor } from "@/types/notification.types";
import {
  notificationEmptyQuerySchema, notificationQuerySchema, notificationReadParamsSchema,
} from "@/validators/notification.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: "Invalid notification request.", details: z.flattenError(error) }, { status: 400, headers });
  }
  if (error instanceof NotificationAuthenticationError) return failure(error.message, 401);
  if (error instanceof NotificationNotFoundError) return failure(error.message, 404);
  if (error instanceof NotificationCursorError) return failure(error.message, 400);
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
    return failure("We can't reach your notifications right now. Please try again.", 503);
  }
  console.error("Unable to process notifications:", error);
  return failure("Internal server error", 500);
}

function queryValues(request: Request) {
  const params = new URL(request.url).searchParams;
  if (new Set(params.keys()).size !== [...params.keys()].length) {
    throw new NotificationCursorError("Query parameters must not be repeated.");
  }
  return Object.fromEntries(params);
}

/** Host is supplied by the browser, not a caller-controlled forwarded-host header. */
function isSameOriginMutation(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  try {
    return origin === new URL(requestUrl.protocol + "//" + host).origin;
  } catch {
    return false;
  }
}

async function hasRequestBody(request: Request): Promise<boolean> {
  const reader = request.body?.getReader();
  if (!reader) return false;
  try {
    // Next may expose an empty stream even when PATCH sends no payload.
    // Stop at the first byte rather than buffering an unbounded unwanted body.
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value.length) {
        await reader.cancel();
        return true;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function createNotificationHandlers(
  getActor: (request: Request) => Promise<NotificationActor | null>,
  service: NotificationService,
) {
  async function resolveActor(request: Request) {
    const actor = await getActor(request);
    if (!actor) throw new NotificationAuthenticationError("Sign in to view your notifications.");
    return actor;
  }
  return {
    GET: async (request: Request) => {
      try {
        const actor = await resolveActor(request);
        const query = notificationQuerySchema.parse(queryValues(request));
        return NextResponse.json({ success: true, data: await service.listOwn(actor, query) }, { headers });
      } catch (error) { return errorResponse(error); }
    },
    PATCH: async (request: Request, context: { params: Promise<{ id: string }> }) => {
      try {
        const actor = await resolveActor(request);
        if (!isSameOriginMutation(request)) return failure("Open notifications in this app to mark them as read.", 403);
        const { id } = notificationReadParamsSchema.parse(await context.params);
        notificationEmptyQuerySchema.parse(queryValues(request));
        // This operation accepts no body or caller-selected identity.
        if (await hasRequestBody(request)) return failure("Mark as read does not accept a request body.", 400);
        return NextResponse.json({ success: true, data: await service.markOwnRead(actor, id) }, { headers });
      } catch (error) { return errorResponse(error); }
    },
  };
}
