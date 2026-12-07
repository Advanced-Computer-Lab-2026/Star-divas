/**
 * File overview: Renders one scheduled lecture, tutorial, or lab with its time,
 * room, instructor, and visual type treatment.
 */
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import Link from "next/link";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";

const ACCENT_BY_TYPE: Record<string, string> = {
  lecture: "border-l-primary",
  tutorial: "border-l-secondary",
  lab: "border-l-tertiary",
};

export default function ScheduleSlotCard({ slot, lectureReviewTermId }: { slot: WeeklyScheduleSlot; lectureReviewTermId?: string }) {
  const normalizedType = (slot.type || "").toLowerCase().trim();
  const accentClass = ACCENT_BY_TYPE[normalizedType] ?? "border-l-border-strong";

  return (
    <article
      className={`rounded-md border border-hairline border-l-[3px] ${accentClass} bg-canvas p-3 text-left`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium text-ink">{slot.courseCode}</p>
        <SlotTypeBadge type={slot.type} />
      </div>
      <p className="mt-1 break-words text-sm text-body">{slot.courseName}</p>
      <p className="mt-2 text-caption font-medium text-muted tabular-nums">
        <time>{slot.startTime}</time> – <time>{slot.endTime}</time>
      </p>
      <p className="mt-1 break-words text-caption text-muted">Room {slot.room}</p>
      {normalizedType === "lecture" && lectureReviewTermId ? (
        <Link
          href={{ pathname: "/professors", query: { course: slot.courseCode, offeringTerm: lectureReviewTermId } }}
          prefetch={false}
          className="mt-1 inline-flex min-h-11 items-center rounded-md text-sm font-medium text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
          aria-label={`Lecture reviews for ${slot.courseCode}`}
        >Lecture reviews</Link>
      ) : null}
    </article>
  );
}
