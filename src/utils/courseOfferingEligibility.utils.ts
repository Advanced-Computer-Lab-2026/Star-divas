export function filterCourseOfferingsForStudent<TOffering extends { courseCode: string }>(
  offerings: TOffering[],
  eligibleCourses: { code: string }[],
  selectedCourses: { code: string }[],
): TOffering[] {
  const allowedCodes = new Set([
    ...eligibleCourses.map((course) => course.code),
    ...selectedCourses.map((course) => course.code),
  ]);
  return offerings.filter((offering) => allowedCodes.has(offering.courseCode));
}
