/**
 * File overview: Renders one scheduled lecture, tutorial, or lab with its time,
 * room, instructor, and visual type treatment.
 */
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";

export default function ScheduleSlotCard({ slot }: { slot: WeeklyScheduleSlot }) {
  return (
    <article className="rounded-md border border-hairline bg-canvas p-3 text-left">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium text-ink">{slot.courseCode}</p>
        <SlotTypeBadge type={slot.type} />
      </div>
      <p className="mt-1 break-words text-sm text-body">{slot.courseName}</p>
      <p className="mt-2 text-sm text-body">
        <time>{slot.startTime}</time> – <time>{slot.endTime}</time>
      </p>
      <p className="mt-1 break-words text-sm text-body">Room {slot.room}</p>
    </article>
  );
}
