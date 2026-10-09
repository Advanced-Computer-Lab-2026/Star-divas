import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const cursorPayloadSchema = z.object({
  version: z.literal(1),
  userId: objectId,
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID),
  createdAt: z.iso.datetime({ precision: 3 }),
  id: objectId,
}).strict();

const cursorSchema = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, context) => {
    try {
      return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Invalid wallet cursor." });
      return z.NEVER;
    }
  }).pipe(cursorPayloadSchema);

/** No student/user selector or filters that could change the wallet's owner. */
export const walletQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("20").transform(Number)
    .refine(value => value >= 1 && value <= 50, "Choose between 1 and 50 transactions."),
  cursor: cursorSchema.optional(),
}).strict();
