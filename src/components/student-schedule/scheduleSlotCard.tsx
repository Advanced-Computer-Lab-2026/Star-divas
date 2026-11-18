/**
 * File overview: Renders one scheduled lecture, tutorial, or lab with its time,
 * room, instructor, and visual type treatment.
 */
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";

const ACCENT_BY_TYPE: Record<string, string> = {
  lecture: "border-l-[#007AFF]",
  tutorial: "border-l-[#5856D6]",
  lab: "border-l-[#34C759]",
};

export default function ScheduleSlotCard({ slot }: { slot: WeeklyScheduleSlot }) {
  const normalizedType = (slot.type || "").toLowerCase().trim();
  const accentClass = ACCENT_BY_TYPE[normalizedType] ?? "border-l-border-strong";

  return (
    <article
      className={`rounded-md border border-hairline border-l-[3px] ${accentClass} bg-canvas p-3 text-left shadow-[var(--shadow-card)]`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold tracking-[-0.008em] text-ink">{slot.courseCode}</p>
        <SlotTypeBadge type={slot.type} />
      </div>
      <p className="mt-1 break-words text-[13px] leading-snug text-body">{slot.courseName}</p>
      <p className="mt-2 text-caption font-medium text-muted tabular-nums">
        <time>{slot.startTime}</time> – <time>{slot.endTime}</time>
      </p>
      <p className="mt-0.5 break-words text-caption text-muted">Room {slot.room}</p>
    </article>
  );
}
