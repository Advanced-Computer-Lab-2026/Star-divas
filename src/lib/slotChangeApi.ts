import type { SlotChangeService } from "@/services/slotChange.service";
import type { RequestActor } from "@/types/scheduleRequest.types";
import { emptyScheduleRequestQuerySchema, requestIdSchema, slotChangeActionSchema, slotChangeQuerySchema, submitSlotChangeSchema } from "@/validators/scheduleRequest.validator";
import { requestActor, requestFailure, requestQuery, requestSignedOut, requestSuccess } from "./scheduleSwapApi";

export function createSlotChangeHandlers(getActor: (request: Request) => Promise<RequestActor | null>, service: SlotChangeService) {
  return {
    GET: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        return requestSuccess(await service.list(actor, slotChangeQuerySchema.parse(requestQuery(request))));
      } catch (error) { return requestFailure(error); }
    },
    POST: async (request: Request) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        return requestSuccess(await service.submit(actor, submitSlotChangeSchema.parse(await request.json())));
      } catch (error) { return requestFailure(error); }
    },
    DETAIL: async (request: Request, context: { params: Promise<{ id: string }> }) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        return requestSuccess(await service.detail(actor, requestIdSchema.parse((await context.params).id)));
      } catch (error) { return requestFailure(error); }
    },
    PATCH: async (request: Request, context: { params: Promise<{ id: string }> }) => {
      try {
        const actor = await requestActor(request, getActor); if (!actor) return requestSignedOut();
        emptyScheduleRequestQuerySchema.parse(requestQuery(request));
        const id = requestIdSchema.parse((await context.params).id);
        return requestSuccess(await service.act(actor, id, slotChangeActionSchema.parse(await request.json())));
      } catch (error) { return requestFailure(error); }
    },
  };
}
