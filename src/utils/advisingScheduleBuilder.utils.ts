export function isProbationaryStudent(student: {
  academicStanding?: string;
  advisingReason?: string;
  gpa?: number;
}): boolean {
  return student.academicStanding === "probation"
    || student.advisingReason === "probation"
    || (typeof student.gpa === "number" && student.gpa >= 3.7);
}

export function isGraduatingWithinOneYear(semester: number): boolean {
  return semester === 9 || semester === 10;
}

export function academicCourseLists(record: {
  completed?: Array<{ code?: string }> | null;
  current?: string[] | null;
  remaining?: string[] | null;
  failed?: string[] | null;
  unattended?: string[] | null;
} | null | undefined) {
  return {
    completedCodes: Array.isArray(record?.completed)
      ? record.completed.flatMap((course) => typeof course?.code === "string" ? [course.code] : [])
      : [],
    currentCodes: Array.isArray(record?.current)
      ? record.current.filter((code): code is string => typeof code === "string")
      : [],
    remainingCodes: Array.isArray(record?.remaining)
      ? record.remaining.filter((code): code is string => typeof code === "string")
      : [],
    failedCodes: Array.isArray(record?.failed)
      ? record.failed.filter((code): code is string => typeof code === "string")
      : [],
    unattendedCodes: Array.isArray(record?.unattended)
      ? record.unattended.filter((code): code is string => typeof code === "string")
      : [],
  };
}

export function standardCreditHourAllowance(semester: number, probation: boolean): number {
  const normalAllowance = semester <= 4 ? 34 : semester <= 6 ? 30 : semester === 7 ? 28 : 24;
  return probation ? Math.ceil(normalAllowance * 0.75) : normalAllowance;
}

export function calculateDraftHours(
  selected: number,
  allowed: number,
  extra: number,
): { remaining: number; maximumTotal: number } {
  const maximumTotal = allowed + extra;
  return {
    remaining: Math.max(0, maximumTotal - selected),
    maximumTotal,
  };
}
