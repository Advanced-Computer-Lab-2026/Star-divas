import type { MultiWaySwapService } from "@/services/multiWaySwap.service";
import type { RequestActor } from "@/types/scheduleRequest.types";
import { multiWaySwapMatchSchema, multiWaySwapQuerySchema, multiWaySwapResponseSchema } from "@/validators/multiWaySwap.validator";
import { emptyScheduleRequestQuerySchema, requestIdSchema } from "@/validators/scheduleRequest.validator";
import { requestActor, requestFailure, requestQuery, requestSignedOut, requestSuccess } from "./scheduleSwapApi";

export function createMultiWaySwapHandlers(getActor: (request: Request) => Promise<RequestActor | null>, service: MultiWaySwapService) {
  return {
    terms: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        return requestSuccess(await service.terms(actor));
      } catch (error) { return requestFailure(error); }
    },
    GET: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        return requestSuccess(await service.list(actor, multiWaySwapQuerySchema.parse(requestQuery(request))));
      } catch (error) { return requestFailure(error); }
    },
    POST: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        const { term } = multiWaySwapMatchSchema.parse(await request.json());
        return requestSuccess(await service.match(actor, term));
      } catch (error) { return requestFailure(error); }
    },
    respond: async (request: Request, context: { params: Promise<{ proposalId: string }> }) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        const id = requestIdSchema.parse((await context.params).proposalId);
        const { action } = multiWaySwapResponseSchema.parse(await request.json());
        return requestSuccess(await service.respond(actor, id, action));
      } catch (error) { return requestFailure(error); }
    },
  };
}
