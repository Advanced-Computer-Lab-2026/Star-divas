import { z } from "zod";
import { ASSESSMENT_TAGS, REPORT_REASONS, TEACHING_TAGS } from "@/types/professorReview.types";

const attendance = z.enum(["regularly", "occasionally", "rarely", "never"]);
const courseCode = z.string().trim().min(1).max(64);
const page = z.coerce.number().int().min(1).max(1000).default(1);
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
export const reviewIdSchema = z.uuid();
export const professorIdSchema = z.string().regex(/^[a-f0-9]{32}$/);

export const professorDirectorySchema = z.object({
  q: z.string().trim().max(100).default(""),
  course: courseCode.optional(),
  offeringTerm: objectId.optional(),
  sort: z.enum(["name", "rating", "reviews"]).default("name"),
  page,
});

export const professorProfileSchema = z.object({
  course: courseCode.optional(),
  term: objectId.optional(),
  page,
});

export const reviewSubmissionSchema = z.strictObject({
  professorId: professorIdSchema,
  courseId: objectId,
  termId: objectId,
  attendance,
  lectureScore: z.number().int().min(1).max(5).nullable(),
  teachingTags: z.array(z.enum(TEACHING_TAGS)).max(6).transform((tags) => [...new Set(tags)]),
  assessmentTags: z.array(z.enum(ASSESSMENT_TAGS)).max(6).transform((tags) => [...new Set(tags)]),
  comment: z.string().trim().max(1000),
}).superRefine((input, ctx) => {
  if ((input.attendance === "rarely" || input.attendance === "never") && input.lectureScore !== null) {
    ctx.addIssue({ code: "custom", path: ["lectureScore"], message: "Lecture scores are for students who attended regularly or occasionally." });
  }
  if (input.lectureScore === null && !input.teachingTags.length && !input.assessmentTags.length && !input.comment) {
    ctx.addIssue({ code: "custom", path: ["comment"], message: "Add a score, a tag, or a comment before submitting." });
  }
});

export const reviewReportSchema = z.strictObject({ reason: z.enum(REPORT_REASONS) });
export const reviewModerationSchema = z.strictObject({
  action: z.enum(["hide", "restore", "dismiss"]),
  reason: z.string().trim().min(3).max(300),
});

export type DirectoryQuery = z.infer<typeof professorDirectorySchema>;
export type ProfileQuery = z.infer<typeof professorProfileSchema>;
export type ReviewSubmission = z.infer<typeof reviewSubmissionSchema>;
export type ModerationInput = z.infer<typeof reviewModerationSchema>;
