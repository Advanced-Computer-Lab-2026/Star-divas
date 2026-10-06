/**
 * File overview: Presents requirement 32's read-only registered-course list and
 * the credit-hour total calculated by the backend.
 */
import type { RegisteredCourse } from "@/types/schedule.types";

interface RegisteredCoursesCardProps {
  courses: RegisteredCourse[];
  totalCreditHours: number;
}

/** Requirement 32: read-only registered courses and canonical credit totals. */
export default function RegisteredCoursesCard({
  courses,
  totalCreditHours,
}: RegisteredCoursesCardProps) {
  return (
    <section aria-labelledby="registered-courses-title" className="rounded-lg border border-hairline bg-canvas">
      <div className="flex flex-wrap items-end justify-between gap-md border-b border-hairline p-md">
        <div>
          <h2 id="registered-courses-title" className="text-xl font-normal text-ink">
            Registered courses
          </h2>
          <p className="mt-xxs text-sm text-muted">
            Credit hours count each registered course once.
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
            <li key={course.courseCode} className="grid gap-xs p-md sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-lg">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{course.courseCode}</p>
                <p className="mt-xxs text-sm text-body">{course.courseName}</p>
              </div>
              <p className="text-sm text-muted">
                <span className="font-medium text-ink">{course.creditHours}</span>{" "}
                {course.creditHours === 1 ? "credit hour" : "credit hours"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
