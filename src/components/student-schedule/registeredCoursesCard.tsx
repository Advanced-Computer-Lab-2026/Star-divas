/**
 * File overview: Renders Requirement 32 registered courses and lets students
 * select a course for the Requirement 33 assigned-slot detail panel.
 */
import type { RegisteredCourse } from "@/types/schedule.types";
import EmptyState from "@/components/ui/emptyState";
import FilterChip from "@/components/ui/filterChip";

interface RegisteredCoursesCardProps {
  courses: RegisteredCourse[];
  totalCreditHours: number;
  selectedCourseCode: string | null;
  onSelectCourse: (courseCode: string) => void;
}

export default function RegisteredCoursesCard({
  courses,
  totalCreditHours,
  selectedCourseCode,
  onSelectCourse,
}: RegisteredCoursesCardProps) {
  return (
    <section aria-labelledby="registered-courses-title" className="rounded-md border border-hairline bg-canvas">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline p-4">
        <div>
          <h2 id="registered-courses-title" className="text-title-lg font-normal text-ink">
            Registered courses
          </h2>
          <p className="mt-1 text-sm text-muted">
            Select a course to view its assigned lecture, tutorial, and lab meetings.
          </p>
        </div>
        <p className="rounded-sm border border-hairline bg-surface-soft px-4 py-3 text-sm text-body">
          Total <span className="ml-2 text-base font-medium text-ink">{totalCreditHours}</span>
          <span className="ml-2">credit hours</span>
        </p>
      </div>

      {courses.length === 0 ? (
        <div className="p-4">
          <EmptyState title="No registered courses">
            No courses are registered for this schedule.
          </EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-hairline" aria-label="Registered course list">
          {courses.map((course) => (
            <li key={course.courseCode}>
              <FilterChip
                selected={selectedCourseCode === course.courseCode}
                aria-pressed={selectedCourseCode === course.courseCode}
                aria-controls="selected-course-slot-details"
                onClick={() => onSelectCourse(course.courseCode)}
                className="w-full justify-between rounded-none px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{course.courseCode}</span>
                  <span className="mt-1 block text-sm text-body">{course.courseName}</span>
                </span>
                <span className="text-sm text-muted">
                  <span className="font-medium text-ink">{course.creditHours}</span>{" "}
                  {course.creditHours === 1 ? "credit hour" : "credit hours"}
                  <span className="ml-2 text-muted">
                    {selectedCourseCode === course.courseCode ? "Selected" : "View slots"}
                  </span>
                </span>
              </FilterChip>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
