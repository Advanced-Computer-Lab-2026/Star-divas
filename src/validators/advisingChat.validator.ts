import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants/users";
import { ADVISING_CHAT_MAX_LENGTH, ADVISING_CHAT_PAGE_SIZE } from "@/types/advisingChat.types";

export const chatStudentIdSchema = z.string().regex(FORMAT_PATTERNS.STUDENT_ID);
export const chatObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/i).transform((id) => id.toLowerCase());

export const chatQuerySchema = z.strictObject({
  termId: chatObjectIdSchema.optional(),
  before: chatObjectIdSchema.optional(),
  after: chatObjectIdSchema.optional(),
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(ADVISING_CHAT_PAGE_SIZE))
    .default(ADVISING_CHAT_PAGE_SIZE),
}).refine(({ before, after, termId }) => !(before && after) && (!(before || after) || !!termId),
  { message: "Use one message cursor with a selected term." });

export const chatSendSchema = z.strictObject({
  termId: chatObjectIdSchema,
  text: z.string().max(ADVISING_CHAT_MAX_LENGTH).trim().min(1),
  assignmentToken: z.string().regex(/^[a-f\d]{64}$/),
});
