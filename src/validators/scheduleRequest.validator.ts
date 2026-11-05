import { z } from "zod";
import { SLOT_CHANGE_REQUEST_STATUSES } from "@/constants";

export const requestIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const emptyScheduleRequestQuerySchema = z.object({}).strict();
const term = requestIdSchema;
const page = z.coerce.number().int().min(1).max(10000).default(1);
export const swapQuerySchema = z.object({ term, page, view: z.enum(["own", "open"]).default("own") }).strict();
export const submitSwapSchema = z.object({
  term, desiredGroups: z.array(z.number().int().positive()).min(1).max(100)
    .refine(groups => new Set(groups).size === groups.length, "Do not repeat desired groups."),
}).strict();
export const swapActionSchema = z.object({ action: z.enum(["complete", "withdraw"]) }).strict();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(value); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Invalid calendar date.");
export const slotChangeQuerySchema = z.object({
  term: term.optional(), page, search: z.string().trim().max(100).optional(),
  status: z.enum(SLOT_CHANGE_REQUEST_STATUSES).optional(), advisorId: requestIdSchema.optional(),
  courseCode: z.string().trim().min(1).max(30).optional(), startDate: date.optional(), endDate: date.optional(),
}).strict().refine(q => !q.startDate || !q.endDate || q.startDate <= q.endDate, "Start date must precede end date.");
export const submitSlotChangeSchema = z.object({ term, currentSlotId: z.string().trim().min(1).max(100),
  courseCode: z.string().trim().min(1).max(30),
  preferenceNote: z.string().trim().max(1000).default("") }).strict();
export const slotChangeActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("withdraw") }).strict(),
  z.object({ action: z.literal("reject"), responseNote: z.string().trim().max(1000).default("") }).strict(),
  z.object({ action: z.literal("approve"), approvedSlotId: z.string().trim().min(1).max(100),
    responseNote: z.string().trim().max(1000).default("") }).strict(),
]);
