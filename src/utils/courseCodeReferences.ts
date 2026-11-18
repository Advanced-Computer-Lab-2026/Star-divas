export interface CourseCodeArrayReference {
  collection: string;
  matchPath: string;
  updatePath: string;
  arrayFilterPath: string;
}

export const COURSE_CODE_ARRAY_REFERENCES: readonly CourseCodeArrayReference[] = [
  {
    collection: "courses",
    matchPath: "prerequisites",
    updatePath: "prerequisites.$[item]",
    arrayFilterPath: "item",
  },
  {
    collection: "schedule_templates",
    matchPath: "slots.courseCode",
    updatePath: "slots.$[item].courseCode",
    arrayFilterPath: "item.courseCode",
  },
  {
    collection: "schedules",
    matchPath: "assignedSlots.courseCode",
    updatePath: "assignedSlots.$[item].courseCode",
    arrayFilterPath: "item.courseCode",
  },
  {
    collection: "schedules",
    matchPath: "selectedCourses",
    updatePath: "selectedCourses.$[item]",
    arrayFilterPath: "item",
  },
  {
    collection: "schedules",
    matchPath: "selectedCourses.courseCode",
    updatePath: "selectedCourses.$[item].courseCode",
    arrayFilterPath: "item.courseCode",
  },
  {
    collection: "schedule_swap_requests",
    matchPath: "registeredCourseCodes",
    updatePath: "registeredCourseCodes.$[item]",
    arrayFilterPath: "item",
  },
  {
    collection: "extra_hours_requests",
    matchPath: "courses.code",
    updatePath: "courses.$[item].code",
    arrayFilterPath: "item.code",
  },
  {
    collection: "graduation_plans",
    matchPath: "terms.courses",
    updatePath: "terms.$[].courses.$[item]",
    arrayFilterPath: "item",
  },
  {
    collection: "users",
    matchPath: "academicRecord.completed.code",
    updatePath: "academicRecord.completed.$[item].code",
    arrayFilterPath: "item.code",
  },
  ...(
    ["current", "remaining", "failed", "unattended"] as const
  ).map((section) => ({
    collection: "users",
    matchPath: `academicRecord.${section}`,
    updatePath: `academicRecord.${section}.$[item]`,
    arrayFilterPath: "item",
  })),
  {
    collection: "users",
    matchPath: "preferences.ranked.value.courseCode",
    updatePath: "preferences.ranked.$[item].value.courseCode",
    arrayFilterPath: "item.value.courseCode",
  },
];

export interface CourseCodeFieldReference {
  collection: string;
  matchPath: string;
  updatePath: string;
}

export const COURSE_CODE_FIELD_REFERENCES: readonly CourseCodeFieldReference[] = [
  { collection: "course_offerings", matchPath: "courseCode", updatePath: "courseCode" },
  { collection: "slot_change_requests", matchPath: "courseCode", updatePath: "courseCode" },
  {
    collection: "mandatory_course_removal_requests",
    matchPath: "courseCode",
    updatePath: "courseCode",
  },
  {
    collection: "exit_exam_requests",
    matchPath: "courseCode",
    updatePath: "courseCode",
  },
];
