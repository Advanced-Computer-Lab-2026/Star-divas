/** Both persisted representations are supported; object metadata is retained on writes. */
export type SelectedCourse = string | { courseCode: string; [key: string]: unknown };

export function selectedCourseCode(value: unknown): string {
  const code = typeof value === "string" ? value
    : value && typeof value === "object" && "courseCode" in value ? value.courseCode : null;
  if (typeof code !== "string" || !code.trim()) {
    throw new Error("A selected course has no valid course code.");
  }
  return code;
}

export function selectedCourseCodes(values: readonly unknown[] | null | undefined): string[] {
  return [...new Set((values ?? []).map(selectedCourseCode))];
}

/** Restrict to the supplied codes, preserving existing objects and their inclusion data. */
export function mergeSelectedCourses(values: readonly SelectedCourse[] | null | undefined, codes: readonly string[]): SelectedCourse[] {
  const existing = new Map<string, SelectedCourse>();
  for (const value of values ?? []) {
    const code = selectedCourseCode(value);
    if (!existing.has(code) || typeof value === "object") existing.set(code, value);
  }
  return [...new Set(codes)].map(code => existing.get(code) ?? code);
}
