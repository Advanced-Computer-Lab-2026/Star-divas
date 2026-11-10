import type { CourseType, Major, TermSeason } from "@/constants";

export const PROBATION_GPA = 3.7;
export const ENGLISH_COURSE_CODES = ["AS 102", "SM 101", "CPS 402", "RPW 401"] as const;
export const BACHELOR_COMPANION_LIMIT = 4;
export const BACHELOR_CORE_LIMIT = 2;
export const BACHELOR_HUMANITY_LIMIT = 2;

export interface RulesCourse {
  code: string;
  title: string;
  creditHours: number | null;
  courseType: CourseType;
  lectureHours: number;
  tutorialHours: number;
  labHours: number;
  prerequisites: string[];
  offeringSeasons: string[];
  placements: Array<{ major: string; semester: number; semesterEnd?: number }>;
}

export interface AllowanceResult {
  standardHours: number | null;
  hours: number | null;
  probation: boolean;
  canIncrease: boolean;
  explanation: string;
}

export interface BachelorEligibilityResult {
  eligible: boolean;
  englishComplete: boolean;
  explanation: string;
}

export function standardCreditAllowance(semester: number | null | undefined): number | null {
  if (semester === null || semester === undefined || !Number.isFinite(semester)) return null;
  if (semester <= 4) return 34;
  if (semester <= 6) return 30;
  if (semester === 7) return 28;
  return 24;
}

export function isProbationStudent(input: {
  gpa?: number | null;
  advisingReason?: string | null;
  academicStanding?: string | null;
}): boolean {
  return (
    input.advisingReason === "probation" ||
    input.academicStanding === "probation" ||
    (typeof input.gpa === "number" && input.gpa >= PROBATION_GPA)
  );
}

export function creditAllowance(input: {
  semester?: number | null;
  gpa?: number | null;
  advisingReason?: string | null;
  academicStanding?: string | null;
}): AllowanceResult {
  const standardHours = standardCreditAllowance(input.semester);
  const probation = isProbationStudent(input);
  if (standardHours === null) {
    return {
      standardHours: null,
      hours: null,
      probation,
      canIncrease: !probation,
      explanation: "Credit-hour allowance needs the student's current semester.",
    };
  }

  const hours = probation ? Math.ceil(standardHours * 0.75) : standardHours;
  const semesterNote =
    (input.semester ?? 0) < 3
      ? " Semesters 1–2 use the semester 3–4 allowance, which is the earliest figure in the rules."
      : "";
  const explanation = probation
    ? `Probation reduces the ${standardHours}-hour allowance by 25%, rounded up to ${hours} hours. This allowance cannot be increased.${semesterNote}`
    : `The allowance for semester ${input.semester} is ${hours} hours.${semesterNote}`;

  return { standardHours, hours, probation, canIncrease: !probation, explanation };
}

export function placementForMajor(course: RulesCourse, major: string | null | undefined) {
  if (!major) return null;
  return course.placements.find((placement) => placement.major === major) ?? null;
}

export function isEnglishCourse(course: Pick<RulesCourse, "code" | "title">): boolean {
  return (
    (ENGLISH_COURSE_CODES as readonly string[]).includes(course.code) ||
    /\benglish\b/i.test(course.title) ||
    course.code.startsWith("RPW")
  );
}

export function bachelorEligibility(input: {
  major?: string | null;
  courses: RulesCourse[];
  completedCodes: string[];
  failedCodes: string[];
}): BachelorEligibilityResult {
  const completed = new Set(input.completedCodes);
  const failed = new Set(input.failedCodes);
  const english = input.courses.filter(isEnglishCourse);
  const englishComplete = english.length > 0 && english.every((course) => completed.has(course.code));

  if (!input.major) {
    return {
      eligible: false,
      englishComplete,
      explanation: "Bachelor-project eligibility needs a declared CS or DMET major.",
    };
  }

  const early = input.courses.filter((course) => {
    const placement = placementForMajor(course, input.major);
    return placement !== null && placement.semester >= 1 && placement.semester <= 6;
  });
  const unfinished = early.filter((course) => !completed.has(course.code));
  const earlyFailed = unfinished.filter((course) => failed.has(course.code));
  const earlyOther = unfinished.filter((course) => !failed.has(course.code));
  const eligible =
    englishComplete &&
    (unfinished.length === 0 ||
      (earlyOther.length === 0 && earlyFailed.length >= 1 && earlyFailed.length <= 2));

  if (!englishComplete) {
    return {
      eligible: false,
      englishComplete,
      explanation: "All English courses, including Research Paper Writing, must be completed.",
    };
  }
  if (eligible && unfinished.length === 0) {
    return {
      eligible: true,
      englishComplete,
      explanation: "All semester 1–6 courses and all English courses, including Research Paper Writing, are complete.",
    };
  }
  if (eligible) {
    return {
      eligible: true,
      englishComplete,
      explanation: `Eligible with ${earlyFailed.length} failed semester 1–6 course${earlyFailed.length === 1 ? "" : "s"} and every English course complete.`,
    };
  }
  return {
    eligible: false,
    englishComplete,
    explanation:
      "Semester 1–6 courses are still unfinished beyond the one or two failed courses the rules allow.",
  };
}

export function isBachelorHumanity(course: Pick<RulesCourse, "code" | "title">): boolean {
  const title = course.title.trim().toLowerCase();
  return (
    course.code.startsWith("DE ") ||
    title === "seminar" ||
    title === "introduction to management" ||
    title === "project management"
  );
}

export function companionKind(course: RulesCourse): "core" | "humanity" | null {
  if (isBachelorHumanity(course)) return "humanity";
  if (course.courseType === "core") return "core";
  return null;
}

export function offeredInSeason(seasons: readonly string[], season: TermSeason): boolean {
  if (season === "Summer") {
    return seasons.some((value) => value === "Summer" || value === "SummerRound1" || value === "SummerRound2");
  }
  return seasons.includes(season);
}

export function prerequisitesMet(course: RulesCourse, completedCodes: ReadonlySet<string>): boolean {
  return course.prerequisites.every((code) => code === "X" || completedCodes.has(code));
}

export function withinProgression(course: RulesCourse, major: Major | string, currentSemester: number): boolean {
  const placement = placementForMajor(course, major);
  if (!placement) return false;
  return placement.semester <= currentSemester + 1;
}

export function sumCreditHours(courses: Array<{ creditHours: number | null }>): {
  hours: number;
  missing: boolean;
} {
  let hours = 0;
  let missing = false;
  for (const course of courses) {
    if (typeof course.creditHours !== "number") missing = true;
    else hours += course.creditHours;
  }
  return { hours, missing };
}

export function removalReasonAllowed(
  reason: "firstMakeup" | "secondMakeup" | "completed157Hours" | "restrictedCoursePair",
  input: { failedCount: number; completedHours: number }
): string | null {
  if (reason === "secondMakeup" && (input.failedCount < 1 || input.failedCount > 2)) {
    return "A second makeup is available only when the student has one or two failed courses.";
  }
  if (reason === "completed157Hours" && input.completedHours <= 157) {
    return "This deferral applies only after the student has completed more than 157 hours.";
  }
  return null;
}
