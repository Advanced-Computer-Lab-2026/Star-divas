/**
 * File overview: Renders the accessible six-day weekly timetable and empty-day
 * states from the schedule's assigned meeting slots.
 */
import { SPACING, TIMETABLE_DAYS } from "@/constants";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";
import { getDaysOff, sortScheduleSlots } from "@/utils/schedule.utils";
import ScheduleSlotCard from "./scheduleSlotCard";

export default function WeeklySchedule({ slots }: { slots: WeeklyScheduleSlot[] }) {
  const ordered = sortScheduleSlots(slots);
  const startTimes = [...new Set(ordered.map((slot) => slot.startTime))].sort();
  const daysOff = getDaysOff(slots);

  return (
    <section aria-labelledby="weekly-calendar-title">
      <div className="mb-sm">
        <h2 id="weekly-calendar-title" className="text-xl font-normal text-ink">Your week at a glance</h2>
        <p className="mt-xxs text-sm text-muted">Meetings grouped by start time. All times are local to Cairo.</p>
        <p className="mt-xs text-xs text-muted md:hidden">Scroll across to see every day.</p>
      </div>
      {slots.length === 0 ? (
        <p className="mb-sm rounded-md border border-hairline bg-surface-soft p-md text-sm text-muted">
          No meetings are assigned to this schedule.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-hairline focus-visible:outline-info-border"
        role="region" aria-label="Weekly schedule, scroll horizontally to see all days" tabIndex={0}>
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `calc(${SPACING.xxl} * 22)` }}>
          <caption className="sr-only">Weekly schedule from Saturday to Thursday, including days off.</caption>
          <thead>
            <tr className="bg-surface-soft">
              <th scope="col" className="border-b border-hairline p-sm text-xs font-medium text-muted"
                style={{ width: `calc(${SPACING.xxl} * 2)` }}>Start time</th>
              {TIMETABLE_DAYS.map((day) => (
                <th key={day} scope="col" className="border-b border-l border-hairline p-sm align-top text-sm font-medium text-ink">
                  {day}
                  {daysOff.includes(day) ? <span className="mt-xxs block text-xs font-normal text-muted">Day off</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(startTimes.length ? startTimes : [null]).map((time) => (
              <tr key={time ?? "empty"} className="border-b border-hairline last:border-b-0">
                <th scope="row" className="p-sm align-top text-xs font-medium text-muted">{time ?? "—"}</th>
                {TIMETABLE_DAYS.map((day) => {
                  const meetings = ordered.filter((slot) => slot.day === day && slot.startTime === time);
                  return (
                    <td key={day} className={`border-l border-hairline align-top ${daysOff.includes(day) ? "bg-surface-soft/50" : "bg-canvas"}`}
                      style={{ padding: `calc(${SPACING.xxs} * 1.5)`, height: `calc(${SPACING.lg} * 3)` }}>
                      <div className="space-y-xs">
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
