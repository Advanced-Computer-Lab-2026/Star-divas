import { z } from "zod";

export const calendarSyncSchema = z.object({
  termId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a valid academic term.").optional(),
}).strict();

export const calendarCallbackSchema = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(1).max(256).optional(),
  error: z.string().max(256).optional(),
});
