import { ACCOUNT_STATUSES, FORMAT_PATTERNS } from "@/constants";
import { z } from "zod";

export const studentAccountStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUSES),
});

export const studentAccountIdSchema = z
  .string()
  .trim()
  .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID");
