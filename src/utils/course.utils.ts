export interface CourseContactHours {
  lectureHours: number;
  tutorialHours: number;
  labHours: number;
}

export function calculateTotalCourseHours(hours: CourseContactHours): number {
  return hours.lectureHours + hours.tutorialHours + hours.labHours;
}
