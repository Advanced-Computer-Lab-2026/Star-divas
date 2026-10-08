/**
 * File overview: Renders one scheduled lecture, tutorial, or lab with its time,
 * room, instructor, and visual type treatment.
 */
import type { SlotType } from "@/constants";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";

const slotStyles: Record<SlotType, string> = {
  lecture: "bg-signature-peach/30 border-signature-peach",
  tutorial: "bg-signature-yellow/30 border-signature-yellow",
  lab: "bg-signature-mint/30 border-signature-mint",
};

export default function ScheduleSlotCard({ slot }: { slot: WeeklyScheduleSlot }) {
  return (
    <article className={`rounded-md border p-sm text-left ${slotStyles[slot.type]}`}>
      <p className="text-sm font-medium text-ink">{slot.courseCode}</p>
      <p className="mt-xxs text-sm text-body break-words">{slot.courseName}</p>
      <p className="mt-xs text-xs font-medium capitalize text-ink">{slot.type}</p>
      <p className="mt-xxs text-xs text-body">
        <time>{slot.startTime}</time> – <time>{slot.endTime}</time>
      </p>
      <p className="mt-xxs text-xs text-body break-words">Room {slot.room}</p>
    </article>
  );
}
