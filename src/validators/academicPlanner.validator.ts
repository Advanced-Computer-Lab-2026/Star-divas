import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";
import { SIMULATOR_GRADES } from "@/types/academicPlanner.types";

export const academicPlannerParamSchema = z.object({
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID),
});

const hypotheticalGradeSchema = z.object({
  courseCode: z.string().trim().min(1).max(30),
  grade: z.enum(SIMULATOR_GRADES),
});

export const saveGpaScenarioSchema = z.object({
  name: z.string().trim().min(1, "Give this scenario a name.").max(80),
  hypotheticalGrades: z.array(hypotheticalGradeSchema).min(1).max(20).superRefine((rows, context) => {
    const codes = rows.map((row) => row.courseCode);
    if (new Set(codes).size !== codes.length) {
      context.addIssue({ code: "custom", message: "Each current course may appear only once." });
    }
  }),
});

export const deleteGpaScenarioQuerySchema = z.object({
  scenarioId: z.string().regex(/^[a-f\d]{24}$/i),
});

export type SaveGpaScenarioInput = z.infer<typeof saveGpaScenarioSchema>;

