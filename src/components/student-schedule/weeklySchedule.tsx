/**
 * File overview: Renders the accessible six-day weekly timetable and empty-day
 * states from the schedule's assigned meeting slots.
 */
import { SPACING, TIMETABLE_DAYS } from "@/constants";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";
import { getDaysOff, sortScheduleSlots } from "@/utils/schedule.utils";
import EmptyState from "@/components/ui/emptyState";
import ScheduleSlotCard from "./scheduleSlotCard";

interface WeeklyScheduleProps {
  slots: WeeklyScheduleSlot[];
  title?: string;
  description?: string;
  regionLabel?: string;
  headingId?: string;
  headingLevel?: "h2" | "h3";
}

export default function WeeklySchedule({
  slots,
  title = "Your week at a glance",
  description = "Meetings grouped by start time. All times are local to Cairo.",
  regionLabel = "Weekly schedule, scroll horizontally to see all days",
  headingId = "weekly-calendar-title",
  headingLevel = "h2",
}: WeeklyScheduleProps) {
  const ordered = sortScheduleSlots(slots);
  const startTimes = [...new Set(ordered.map((slot) => slot.startTime))].sort();
  const daysOff = getDaysOff(slots);
  const Heading = headingLevel;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3">
        <Heading id={headingId} className="text-title-lg font-normal text-ink">{title}</Heading>
        <p className="mt-1 text-sm text-muted">{description}</p>
        <p className="mt-2 text-sm text-muted md:hidden">Scroll across to see every day.</p>
      </div>
      {slots.length === 0 ? (
        <EmptyState title="No meetings assigned" className="mb-3">
          No meetings are assigned to this schedule.
        </EmptyState>
      ) : null}
      <div className="overflow-x-auto rounded-md border border-hairline focus-visible:outline-info-border"
        role="region" aria-label={regionLabel} tabIndex={0}>
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `calc(${SPACING.xxl} * 22)` }}>
          <caption className="sr-only">Weekly schedule from Saturday to Thursday, including days off.</caption>
          <thead>
            <tr className="bg-surface-soft">
              <th scope="col" className="border-b border-hairline px-4 py-3 text-sm font-medium text-muted"
                style={{ width: `calc(${SPACING.xxl} * 2)` }}>Start time</th>
              {TIMETABLE_DAYS.map((day) => (
                <th key={day} scope="col" className="border-b border-l border-hairline px-4 py-3 align-top text-sm font-medium text-ink">
                  {day}
                  {daysOff.includes(day) ? <span className="mt-1 block text-sm font-normal text-muted">Day off</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(startTimes.length ? startTimes : [null]).map((time) => (
              <tr key={time ?? "empty"} className="border-b border-hairline last:border-b-0">
                <th scope="row" className="px-4 py-3 align-top text-sm font-medium text-muted">{time ?? "—"}</th>
                {TIMETABLE_DAYS.map((day) => {
                  const meetings = ordered.filter((slot) => slot.day === day && slot.startTime === time);
                  return (
                    <td key={day} className={`border-l border-hairline align-top ${daysOff.includes(day) ? "bg-surface-soft" : "bg-canvas"}`}
                      style={{ padding: `calc(${SPACING.xxs} * 1.5)`, height: `calc(${SPACING.lg} * 3)` }}>
                      <div className="space-y-2">
                        {meetings.map((slot, index) => <ScheduleSlotCard key={`${slot.courseCode}:${slot.slotId}:${index}`} slot={slot} />)}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
