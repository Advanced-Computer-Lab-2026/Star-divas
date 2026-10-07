/**
 * File overview: Presents the registered-course list and lets a student select
 * one course for requirement 33's assigned-slot details.
 */
import type { RegisteredCourse } from "@/types/schedule.types";

interface RegisteredCoursesCardProps {
  courses: RegisteredCourse[];
  totalCreditHours: number;
  selectedCourseCode: string | null;
  onSelectCourse: (courseCode: string) => void;
}

/** Requirements 32–33: registered courses, credit totals, and course selection. */
export default function RegisteredCoursesCard({
  courses,
  totalCreditHours,
  selectedCourseCode,
  onSelectCourse,
}: RegisteredCoursesCardProps) {
  return (
    <section aria-labelledby="registered-courses-title" className="rounded-lg border border-hairline bg-canvas">
      <div className="flex flex-wrap items-end justify-between gap-md border-b border-hairline p-md">
        <div>
          <h2 id="registered-courses-title" className="text-xl font-normal text-ink">
            Registered courses
          </h2>
          <p className="mt-xxs text-sm text-muted">
            Select a course to view its assigned lecture, tutorial, and lab meetings.
          </p>
        </div>
        <p className="rounded-md bg-signature-cream px-md py-sm text-sm text-body">
          Total <span className="ml-xs text-lg font-medium text-ink">{totalCreditHours}</span>
          <span className="ml-xs">credit hours</span>
        </p>
      </div>

      {courses.length === 0 ? (
        <p className="p-md text-sm text-muted">No courses are registered for this schedule.</p>
      ) : (
        <ul className="divide-y divide-hairline" aria-label="Registered course list">
          {courses.map((course) => (
            <li key={course.courseCode}>
              <button
                type="button"
                aria-pressed={selectedCourseCode === course.courseCode}
                aria-controls="selected-course-slot-details"
                onClick={() => onSelectCourse(course.courseCode)}
                className={`grid w-full gap-xs p-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-info-border sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-lg ${
                  selectedCourseCode === course.courseCode ? "bg-surface-soft" : "bg-canvas"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{course.courseCode}</span>
                  <span className="mt-xxs block text-sm text-body">{course.courseName}</span>
                </span>
                <span className="text-sm text-muted">
                  <span className="font-medium text-ink">{course.creditHours}</span>{" "}
                  {course.creditHours === 1 ? "credit hour" : "credit hours"}
                  <span className="ml-sm text-link">
                    {selectedCourseCode === course.courseCode ? "Selected" : "View slots"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
