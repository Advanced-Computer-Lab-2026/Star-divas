import { z } from "zod";

export const extraHoursFinancialRecordIdSchema = z.string()
  .regex(/^[a-f0-9]{24}$/i, "Invalid financial-record ID.");

export const reverseExtraHoursFinancialRecordSchema = z.object({
  reason: z.string().trim().min(1, "Enter a reason for this reversal.")
    .max(1000, "The reason must be 1,000 characters or fewer."),
}).strict();

export type ReverseExtraHoursFinancialRecordInput =
  z.infer<typeof reverseExtraHoursFinancialRecordSchema>;
