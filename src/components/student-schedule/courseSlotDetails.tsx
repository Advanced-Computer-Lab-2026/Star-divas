/**
 * File overview: Displays every assigned lecture, tutorial, and lab meeting for
 * the registered course selected by the student under requirement 33.
 */
import { SLOT_TYPES } from "@/constants";
import EmptyState from "@/components/ui/emptyState";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import SectionHeading from "@/components/shared/sectionHeading";
import type { RegisteredCourse } from "@/types/schedule.types";

const TYPE_HEADINGS: Record<(typeof SLOT_TYPES)[number], string> = {
  lecture: "Lectures",
  tutorial: "Tutorials",
  lab: "Labs",
};

interface CourseSlotDetailsProps {
  course?: RegisteredCourse;
}

/** Requirement 33: read-only details for the selected registered course. */
export default function CourseSlotDetails({ course }: CourseSlotDetailsProps) {
  return (
    <section
      id="selected-course-slot-details"
      aria-labelledby="course-slot-details-title"
      aria-live="polite"
      className="space-y-4 rounded-md border border-hairline bg-canvas p-6"
    >
      <SectionHeading id="course-slot-details-title" title="Assigned meetings" level="h3" />

      {!course ? (
        <EmptyState title="No course selected">
          Select a registered course to view its lecture, tutorial, and lab details.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <div className="border-b border-hairline pb-4">
            <p className="text-base font-medium text-ink">{course.courseCode}</p>
            <p className="mt-1 text-sm text-body">{course.courseName}</p>
            <p className="mt-2 text-sm text-muted tabular-nums">
              {course.assignedSlots.length} assigned {course.assignedSlots.length === 1 ? "meeting" : "meetings"}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {SLOT_TYPES.map((type) => {
              const meetings = course.assignedSlots.filter((slot) => slot.type === type);
              return (
                <section key={type} aria-labelledby={`${type}-slot-title`} className="space-y-2">
                  <h3 id={`${type}-slot-title`} className="text-base font-medium text-ink">
                    {TYPE_HEADINGS[type]}
                  </h3>
                  {meetings.length === 0 ? (
                    <p className="rounded-md border border-hairline bg-surface-soft p-4 text-sm text-muted">
                      No {type} assigned.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {meetings.map((meeting) => (
                        <li key={meeting.slotId} className="rounded-md border border-hairline bg-canvas p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-ink">{meeting.day}</p>
                            <SlotTypeBadge type={type} />
                          </div>
                          <p className="mt-1 text-sm text-body">
                            <time>{meeting.startTime}</time> – <time>{meeting.endTime}</time>
                          </p>
                          <p className="mt-1 text-sm text-body">Room {meeting.room}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
