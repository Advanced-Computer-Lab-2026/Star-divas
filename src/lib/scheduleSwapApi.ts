import { z } from "zod";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { ScheduleRequestError } from "@/services/scheduleRequest.errors";
import type { ScheduleSwapService } from "@/services/scheduleSwap.service";
import type { RequestActor } from "@/types/scheduleRequest.types";
import { emptyScheduleRequestQuerySchema, requestIdSchema, submitSwapSchema, swapActionSchema, swapQuerySchema } from "@/validators/scheduleRequest.validator";

export const scheduleRequestHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export function requestSuccess(data: unknown) { return Response.json({ success: true, data }, { headers: scheduleRequestHeaders }); }
export function requestFailure(error: unknown) {
  let status = 500, message = "Unable to process this schedule request. Please try again.";
  if (error instanceof ScheduleRequestError) { status = error.status; message = error.message; }
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return Response.json({ error: "Invalid schedule request.", ...(error instanceof z.ZodError ? { details: z.flattenError(error) } : {}) }, { status: 400, headers: scheduleRequestHeaders });
  }
  if (typeof error === "object" && error && "code" in error && error.code === 11000) { status = 409; message = "An active request already exists. Refresh the page."; }
  if (error instanceof Error && ["DatabaseConfigurationError", "DatabaseConnectionError"].includes(error.name)) {
    status = 503; message = "Schedule requests are temporarily unavailable. Please try again.";
  }
  if (status === 500) console.error("Schedule request failed:", error instanceof Error ? error.name : "Unknown error");
  return Response.json({ error: message }, { status, headers: scheduleRequestHeaders });
}
export function requestQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  if ([...params.keys()].length !== new Set(params.keys()).size) throw new ScheduleRequestError("Query parameters must not repeat.", 400);
  return Object.fromEntries(params);
}
export async function requestActor(request: Request, getActor: (request: Request) => Promise<RequestActor | null>) {
  const actor = await getActor(request);
  if (!actor) return null;
  if (request.method !== "GET" && !isSameOriginMutation(request)) throw new ScheduleRequestError("Open this page in the app to make changes.", 403);
  return actor;
}
export const requestSignedOut = () => Response.json({ error: "Sign in to view schedule requests." }, { status: 401, headers: scheduleRequestHeaders });
export function createScheduleSwapHandlers(getActor: (request: Request) => Promise<RequestActor | null>, service: ScheduleSwapService) {
  return {
    GET: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        return requestSuccess(await service.list(actor, swapQuerySchema.parse(requestQuery(request))));
      } catch (error) { return requestFailure(error); }
    },
    POST: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        return requestSuccess(await service.submit(actor, submitSwapSchema.parse(await request.json())));
      } catch (error) { return requestFailure(error); }
    },
    PATCH: async (request: Request, context: { params: Promise<{ id: string }> }) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        const id = requestIdSchema.parse((await context.params).id);
        const { action } = swapActionSchema.parse(await request.json());
        return requestSuccess(await service.act(actor, id, action));
      } catch (error) { return requestFailure(error); }
    },
  };
}
