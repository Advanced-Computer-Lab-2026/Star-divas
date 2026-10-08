/**
 * File overview: Displays every assigned lecture, tutorial, and lab meeting for
 * the registered course selected by the student under requirement 33.
 */
import { SLOT_TYPES, type SlotType } from "@/constants";
import type { RegisteredCourse } from "@/types/schedule.types";

const typeStyles: Record<SlotType, string> = {
  lecture: "border-signature-peach bg-signature-peach/30",
  tutorial: "border-signature-yellow bg-signature-yellow/30",
  lab: "border-signature-mint bg-signature-mint/30",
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
      className="rounded-lg border border-hairline bg-canvas p-md"
    >
      <h2 id="course-slot-details-title" className="text-xl font-normal text-ink">
        Assigned course slots
      </h2>

      {!course ? (
        <p className="mt-xs text-sm text-muted">
          Select a registered course to view its lecture, tutorial, and lab details.
        </p>
      ) : (
        <div className="mt-md">
          <div className="border-b border-hairline pb-md">
            <p className="text-sm font-medium text-ink">{course.courseCode}</p>
            <p className="mt-xxs text-sm text-body">{course.courseName}</p>
            <p className="mt-xs text-xs text-muted">
              {course.assignedSlots.length} assigned {course.assignedSlots.length === 1 ? "meeting" : "meetings"}
            </p>
          </div>

          <div className="mt-md grid gap-md md:grid-cols-3">
            {SLOT_TYPES.map((type) => {
              const meetings = course.assignedSlots.filter((slot) => slot.type === type);
              return (
                <section key={type} aria-labelledby={`${type}-slot-title`}>
                  <h3 id={`${type}-slot-title`} className="text-sm font-medium capitalize text-ink">
                    {type}
                  </h3>
                  {meetings.length === 0 ? (
                    <p className="mt-xs rounded-md border border-hairline bg-surface-soft p-sm text-xs text-muted">
                      No {type} assigned.
                    </p>
                  ) : (
                    <ul className="mt-xs space-y-xs">
                      {meetings.map((meeting) => (
                        <li key={meeting.slotId} className={`rounded-md border p-sm ${typeStyles[type]}`}>
                          <p className="text-sm font-medium text-ink">{meeting.day}</p>
                          <p className="mt-xxs text-sm text-body">
                            <time>{meeting.startTime}</time> – <time>{meeting.endTime}</time>
                          </p>
                          <p className="mt-xxs text-sm text-body">Room {meeting.room}</p>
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
