import type { z } from "zod";
import {
  COURSE_OFFERING_SEASON_LABELS,
  COURSE_OFFERING_SEASONS,
  COURSE_TYPES,
  FACULTIES,
  MAJORS,
  type CourseOfferingSeason,
} from "@/constants";
import { courseCatalogueSchema } from "@/validators/course.validator";
import type { CourseCatalogueInput } from "@/types/course.types";
import type { CourseCsvImportValidation } from "@/types/courseImport.types";

const REQUIRED_HEADERS = [
  "code", "name", "creditHours", "courseType", "faculty", "major",
  "recommendedSemester", "offeringSeason", "prerequisites",
] as const;

/** Parses RFC-4180-style quoted cells without accepting an incomplete quoted row. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("The CSV ends inside a quoted value.");
  row.push(cell.replace(/\r$/, ""));
  if (row.some(value => value.trim()) || rows.length === 0) rows.push(row);
  return rows;
}
function splitValues(value: string): string[] {
  return value.split("|").map(item => item.trim()).filter(Boolean);
}

const OFFERING_SEASON_ALIASES: Record<string, readonly CourseOfferingSeason[]> = {
  winter: ["Winter"],
  spring: ["Spring"],
  summerround1: ["SummerRound1"],
  summerround2: ["SummerRound2"],
  summer: ["SummerRound1", "SummerRound2"],
};

/**
 * Accepts stored values (`SummerRound1`), display labels (`Summer round 1`), and the
 * legacy `Summer`, which covers both rounds. Unknown values pass through so the schema
 * reports them.
 */
function parseOfferingSeasons(value: string): string[] {
  const seasons: string[] = [];
  for (const item of splitValues(value)) {
    const aliases = OFFERING_SEASON_ALIASES[item.toLowerCase().replace(/[\s_-]+/g, "")];
    for (const season of aliases ?? [item]) {
      if (!seasons.includes(season)) seasons.push(season);
    }
  }
  return seasons;
}

function parseNumber(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

function orList(values: readonly string[]): string {
  return values.length < 2
    ? values.join("")
    : `${values.slice(0, -1).join(", ")} or ${values[values.length - 1]}`;
}

const CONTACT_HOUR_LABELS: Record<string, string> = {
  lectureHours: "Lecture hours",
  tutorialHours: "Tutorial hours",
  labHours: "Lab hours",
};

/** Maps a catalogue schema issue to plain English for the CSV columns an administrator edits. */
function csvIssueMessage(issue: z.core.$ZodIssue): string {
  const [field, , nestedField] = issue.path;
  const isCustom = issue.code === "custom";
  switch (field) {
    case "code":
      return "Course code is required and must be 40 characters or fewer.";
    case "title":
      return "Name is required and must be 200 characters or fewer.";
    case "creditHours":
      return isCustom
        ? "Credit hours must equal lecture + tutorial + lab hours."
        : "Credit hours must be a number greater than 0.";
    case "lectureHours":
    case "tutorialHours":
    case "labHours":
      return `${CONTACT_HOUR_LABELS[field]} must be a number of 0 or more.`;
    case "courseType":
      return `Course type must be ${orList(COURSE_TYPES)}.`;
    case "faculty":
      return `Faculty must be ${orList(FACULTIES)}.`;
    case "placements":
      if (nestedField === "major") return `Major must be ${orList(MAJORS)}.`;
      if (nestedField === "semester" || nestedField === "semesterEnd") {
        return "Recommended semester must be a whole number from 1 to 10.";
      }
      return isCustom
        ? "Each major can appear only once."
        : "Add at least one major with a recommended semester.";
    case "offeringSeasons":
      if (isCustom) return "Each offering season can appear only once.";
      if (issue.code === "too_small") return "Add at least one offering season.";
      return `Offering season must be ${orList(COURSE_OFFERING_SEASONS.map(season => COURSE_OFFERING_SEASON_LABELS[season]))}.`;
    case "prerequisites":
      if (isCustom) {
        return issue.message.includes("own")
          ? "A course cannot be its own prerequisite."
          : "Each prerequisite can appear only once.";
      }
      return "Prerequisite codes must be 40 characters or fewer.";
    default:
      return "This row is not a valid course.";
  }
}

/**
 * Validates the complete upload before persistence. Multi-value cells use `|`.
 * Contact-hour columns are optional because requirement 128 only requires credit
 * hours; when absent, the imported credit value is stored as lecture hours so the
 * catalogue's existing derived-credit invariant remains intact.
 */
export function validateCourseCsv(input: string): CourseCsvImportValidation {
  const errors: string[] = [];
  let records: string[][];
  try {
    records = parseCsv(input.replace(/^\uFEFF/, ""));
  } catch (error) {
    return { rows: [], rowNumbers: [], errors: [error instanceof Error ? error.message : "Invalid CSV file."] };
  }
  if (records.length < 2) return { rows: [], rowNumbers: [], errors: ["Add a header row and at least one course row."] };

  const headers = records[0].map(header => header.trim());
  const duplicates = headers.filter((header, index) => header && headers.indexOf(header) !== index);
  if (duplicates.length > 0) errors.push(`Header: duplicate column${duplicates.length > 1 ? "s" : ""} ${[...new Set(duplicates)].join(", ")}.`);
  for (const header of REQUIRED_HEADERS) {
    if (!headers.includes(header)) errors.push(`Header: missing required column ${header}.`);
  }
  if (errors.length > 0) return { rows: [], rowNumbers: [], errors };

  const column = (values: string[], name: string) => values[headers.indexOf(name)]?.trim() ?? "";
  const rows: CourseCatalogueInput[] = [];
  const rowNumbers: number[] = [];
  const codes = new Set<string>();
  records.slice(1).forEach((values, offset) => {
    const rowNumber = offset + 2;
    if (values.every(value => !value.trim())) return;
    if (values.length > headers.length && values.slice(headers.length).some(value => value.trim())) {
      errors.push(`Row ${rowNumber}: contains more values than the header row.`);
      return;
    }

    const creditHours = parseNumber(column(values, "creditHours"));
    const hasContactColumns = ["lectureHours", "tutorialHours", "labHours"].some(name => headers.includes(name));
    const lectureHours = hasContactColumns ? parseNumber(column(values, "lectureHours") || "0") : creditHours;
    const tutorialHours = parseNumber(column(values, "tutorialHours") || "0");
    const labHours = parseNumber(column(values, "labHours") || "0");
    const majors = splitValues(column(values, "major"));
    const semesters = splitValues(column(values, "recommendedSemester"));
    if (majors.length !== semesters.length) {
      errors.push(`Row ${rowNumber}: major and recommendedSemester must contain the same number of | separated values.`);
      return;
    }
    const candidate = {
      code: column(values, "code"),
      title: column(values, "name"),
      lectureHours,
      tutorialHours,
      labHours,
      creditHours,
      courseType: column(values, "courseType"),
      faculty: column(values, "faculty"),
      placements: majors.map((major, index) => ({ major, semester: parseNumber(semesters[index]) })),
      offeringSeasons: parseOfferingSeasons(column(values, "offeringSeason")),
      prerequisites: splitValues(column(values, "prerequisites")),
    };
    const parsed = courseCatalogueSchema.safeParse(candidate);
    if (!parsed.success) {
      const prefix = `Row ${rowNumber}${candidate.code ? ` (${candidate.code})` : ""}`;
      for (const message of new Set(parsed.error.issues.map(csvIssueMessage))) {
        errors.push(`${prefix}: ${message}`);
      }
      return;
    }
    if (codes.has(parsed.data.code)) {
      errors.push(`Row ${rowNumber} (${parsed.data.code}): duplicate course code in this file.`);
      return;
    }
    codes.add(parsed.data.code);
    rows.push(parsed.data);
    rowNumbers.push(rowNumber);
  });
  if (rows.length === 0 && errors.length === 0) errors.push("Add at least one non-empty course row.");
  return { rows, rowNumbers, errors };
}
