import { z } from "zod";
import { requestIdSchema } from "./scheduleRequest.validator";

export const multiWaySwapQuerySchema = z.object({
  term: requestIdSchema.optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
}).strict();
export const multiWaySwapMatchSchema = z.object({ term: requestIdSchema }).strict();
export const multiWaySwapResponseSchema = z.object({ action: z.enum(["confirm", "decline"]) }).strict();
