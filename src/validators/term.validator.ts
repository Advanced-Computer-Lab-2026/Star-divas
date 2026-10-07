import { z } from "zod";
import { TERM_SEASONS } from "@/constants";

const academicYearRegex = /^\d{4}\/\d{4}$/;
const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

const dateOnlySchema = z
  .string()
  .regex(dateOnlyRegex, "Enter a valid date")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Enter a valid calendar date");

export const createTermSchema = z
  .object({
    academicYear: z
      .string()
      .trim()
      .regex(academicYearRegex, "Academic year must use YYYY/YYYY format"),
    season: z.enum(TERM_SEASONS),
    termStart: dateOnlySchema,
    termEnd: dateOnlySchema,
    teachingStart: dateOnlySchema,
    teachingEnd: dateOnlySchema,
    advisingDeadline: dateOnlySchema,
    swapDeadline: dateOnlySchema,
  })
  .superRefine((term, context) => {
    if (term.termStart > term.termEnd) {
      context.addIssue({
        code: "custom",
        path: ["termEnd"],
        message: "Term end must be on or after term start",
      });
    }

    if (term.teachingStart > term.teachingEnd) {
      context.addIssue({
        code: "custom",
        path: ["teachingEnd"],
        message: "Teaching end must be on or after teaching start",
      });
    }

    if (
      term.teachingStart < term.termStart ||
      term.teachingEnd > term.termEnd
    ) {
      context.addIssue({
        code: "custom",
        path: ["teachingStart"],
        message: "Teaching dates must fall within the term dates",
      });
    }
  });

export type CreateTermInput = z.infer<typeof createTermSchema>;
