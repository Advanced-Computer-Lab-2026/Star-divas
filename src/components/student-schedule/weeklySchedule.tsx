/**
 * File overview: Renders the accessible six-day weekly timetable and empty-day
 * states from the schedule's assigned meeting slots.
 */
import { SPACING, TIMETABLE_DAYS } from "@/constants";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";
import { getDaysOff, sortScheduleSlots } from "@/utils/schedule.utils";
import EmptyState from "@/components/ui/emptyState";
import SectionHeading from "@/components/shared/sectionHeading";
import ScheduleSlotCard from "./scheduleSlotCard";

interface WeeklyScheduleProps {
  slots: WeeklyScheduleSlot[];
  title?: string;
  description?: string;
  regionLabel?: string;
  headingId?: string;
  level?: "h2" | "h3";
}

export default function WeeklySchedule({
  slots,
  title = "Your week at a glance",
  description = "Meetings grouped by start time. All times are local to Cairo.",
  regionLabel = "Weekly schedule, scroll horizontally to see all days",
  headingId = "weekly-calendar-title",
  level = "h2",
}: WeeklyScheduleProps) {
  const ordered = sortScheduleSlots(slots);
  const startTimes = [...new Set(ordered.map((slot) => slot.startTime))].sort();
  const daysOff = getDaysOff(slots);

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div>
        <SectionHeading id={headingId} level={level} title={title} description={description} />
        <p className="mt-2 text-caption text-muted md:hidden">Scroll across to see every day.</p>
      </div>
      {slots.length === 0 ? (
        <EmptyState title="No meetings assigned">
          No meetings are assigned to this schedule.
        </EmptyState>
      ) : null}
      <div
        className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
        role="region"
        aria-label={regionLabel}
        tabIndex={0}
      >
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `calc(${SPACING.xxl} * 22)` }}>
          <caption className="sr-only">Weekly schedule from Saturday to Thursday, including days off.</caption>
          <thead>
            <tr className="border-b border-hairline bg-surface-hover">
              <th
                scope="col"
                className="px-4 py-3 text-caption font-semibold text-muted"
                style={{ width: `calc(${SPACING.xxl} * 2)` }}
              >
                Start time
              </th>
              {TIMETABLE_DAYS.map((day) => (
                <th key={day} scope="col" className="border-l border-hairline px-4 py-3 align-top text-sm font-semibold text-ink">
                  <span>{day}</span>
                  {daysOff.includes(day) ? (
                    <span className="mt-1 block text-caption font-medium text-muted">Day off</span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(startTimes.length ? startTimes : [null]).map((time) => (
              <tr key={time ?? "empty"} className="border-b border-hairline last:border-b-0">
                <th scope="row" className="bg-surface-hover/60 px-4 py-3 align-top text-sm font-semibold tabular-nums text-muted">
                  {time ?? "—"}
                </th>
                {TIMETABLE_DAYS.map((day) => {
                  const meetings = ordered.filter((slot) => slot.day === day && slot.startTime === time);
                  return (
                    <td
                      key={day}
                      className={`border-l border-hairline align-top ${daysOff.includes(day) ? "bg-surface-soft/75" : "bg-canvas"}`}
                      style={{ padding: `calc(${SPACING.xxs} * 1.5)`, height: `calc(${SPACING.lg} * 3)` }}
                    >
                      <div className="space-y-2">
                        {meetings.map((slot, index) => (
                          <ScheduleSlotCard key={`${slot.courseCode}:${slot.slotId}:${index}`} slot={slot} />
                        ))}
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
