import { z } from "zod";
import { COURSE_TYPES, FACULTIES, MAJORS, TERM_SEASONS } from "@/constants";
import type { MetDmetCurriculumCourse } from "@/data/metDmetCurriculum";

const courseCode = z.string().trim().min(1).max(40);

const curriculumCourseSchema = z.object({
  code: courseCode,
  title: z.string().trim().min(1).max(200),
  lectureHours: z.number().finite().min(0),
  tutorialHours: z.number().finite().min(0),
  labHours: z.number().finite().min(0),
  totalHours: z.number().finite().min(0),
  sourceTotalHours: z.union([z.number().finite().min(0), z.array(z.number().finite().min(0))]),
  creditHours: z.number().finite().positive(),
  courseType: z.enum(COURSE_TYPES),
  faculty: z.enum(FACULTIES),
  placements: z.array(
    z.object({
      major: z.enum(MAJORS),
      semester: z.number().int().min(1).max(10),
      semesterEnd: z.number().int().min(1).max(10).optional(),
    })
  ).min(1),
  offeringSeasons: z.array(z.enum(TERM_SEASONS)),
  prerequisites: z.array(courseCode),
});

export interface CurriculumImportValidation {
  rows: MetDmetCurriculumCourse[];
  errors: string[];
  warnings: string[];
}

export function validateCurriculumImport(
  input: readonly unknown[]
): CurriculumImportValidation {
  const rows: MetDmetCurriculumCourse[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const codes = new Set<string>();

  input.forEach((candidate, index) => {
    const parsed = curriculumCourseSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(
          `Row ${index + 1}: ${issue.path.join(".") || "row"}: ${issue.message}`
        );
      }
      return;
    }

    const row = parsed.data;
    if (codes.has(row.code)) {
      errors.push(`Row ${index + 1} (${row.code}): duplicate course code`);
    }
    codes.add(row.code);

    if (
      row.placements.some(
        ({ semester, semesterEnd }) =>
          semesterEnd !== undefined && semesterEnd < semester
      )
    ) {
      errors.push(`Row ${index + 1} (${row.code}): invalid recommended semester range`);
    }
    if (
      new Set(row.placements.map(({ major }) => major)).size !==
      row.placements.length
    ) {
      errors.push(`Row ${index + 1} (${row.code}): duplicate major placement`);
    }
    if (new Set(row.offeringSeasons).size !== row.offeringSeasons.length) {
      errors.push(`Row ${index + 1} (${row.code}): duplicate offering season`);
    }
    if (new Set(row.prerequisites).size !== row.prerequisites.length) {
      errors.push(`Row ${index + 1} (${row.code}): duplicate prerequisite`);
    }
    if (row.prerequisites.includes(row.code)) {
      errors.push(`Row ${index + 1} (${row.code}): a course cannot require itself`);
    }

    const sourceTotals = Array.isArray(row.sourceTotalHours)
      ? row.sourceTotalHours
      : [row.sourceTotalHours];
    if (sourceTotals.some((total) => total !== row.totalHours)) {
      warnings.push(
        `${row.code}: source lists total hours ${sourceTotals.join(" and ")}, ` +
          `but contact hours sum to ${row.totalHours}; importing the calculated total`
      );
    }
    if (row.creditHours !== row.totalHours) {
      errors.push(
        `Row ${index + 1} (${row.code}): credit hours must equal the contact-hour sum`
      );
    }
    rows.push(row);
  });

  const rowCodes = new Set(rows.map(({ code }) => code));
  rows.forEach((row, index) => {
    for (const prerequisite of row.prerequisites) {
      if (!rowCodes.has(prerequisite)) {
        errors.push(
          `Row ${index + 1} (${row.code}): prerequisite ${prerequisite} is not in the curriculum`
        );
      }
    }
  });

  return { rows, errors, warnings };
}
