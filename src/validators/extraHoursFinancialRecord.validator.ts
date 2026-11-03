import { z } from "zod";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const cursorPayloadSchema = z.object({
  version: z.literal(1),
  userId: objectId,
  createdAt: z.iso.datetime({ precision: 3 }),
  id: objectId,
}).strict();

const cursorSchema = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, context) => {
    try {
      return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Invalid financial-record cursor." });
      return z.NEVER;
    }
  }).pipe(cursorPayloadSchema);

export const extraHoursFinancialRecordQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("20").transform(Number)
    .refine(value => value >= 1 && value <= 50, "Choose between 1 and 50 financial records."),
  cursor: cursorSchema.optional(),
}).strict();
