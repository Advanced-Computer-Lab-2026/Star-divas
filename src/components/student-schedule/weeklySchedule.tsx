/**
 * File overview: Renders the accessible six-day weekly timetable and empty-day
 * states from the schedule's assigned meeting slots.
 */
import { SPACING, TIMETABLE_DAYS } from "@/constants";
import type { ReactNode } from "react";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";
import { getDaysOff, sortScheduleSlots } from "@/utils/schedule.utils";
import EmptyState from "@/components/ui/emptyState";
import SectionHeading from "@/components/shared/sectionHeading";
import ScheduleSlotCard from "./scheduleSlotCard";

interface WeeklyScheduleProps {
  slots: WeeklyScheduleSlot[];
  lectureReviewTermId?: string;
  /** Optional baseline start times (e.g. all 5 GUC slots) always shown as columns even when empty. */
  extraStartTimes?: readonly string[];
  /** null hides the visible heading (kept for screen readers); actions then sit alone on the right. */
  title?: string | null;
  description?: string;
  regionLabel?: string;
  headingId?: string;
  level?: "h2" | "h3";
  actions?: ReactNode;
}

export default function WeeklySchedule({
  slots,
  lectureReviewTermId,
  extraStartTimes,
  title = "Your week at a glance",
  description = "Days down the side, start times across the top. All times are local to Cairo.",
  regionLabel = "Weekly schedule, scroll horizontally to see all start times",
  headingId = "weekly-calendar-title",
  level = "h2",
  actions,
}: WeeklyScheduleProps) {
  const ordered = sortScheduleSlots(slots);
  const startTimes = [
    ...new Set([
      ...(extraStartTimes ?? []),
      ...ordered.map((slot) => slot.startTime),
    ]),
  ].sort();
  const daysOff = getDaysOff(slots);

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      {title === null ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {level === "h3" ? <h3 id={headingId} className="sr-only">Weekly schedule</h3> : <h2 id={headingId} className="sr-only">Weekly schedule</h2>}
          <p className="text-caption text-muted md:hidden">Scroll across to see every start time.</p>
          {actions ? <div className="ml-auto">{actions}</div> : null}
        </div>
      ) : (
        <div>
          <SectionHeading id={headingId} level={level} title={title} description={description} actions={actions} />
          <p className="mt-2 text-caption text-muted md:hidden">Scroll across to see every start time.</p>
        </div>
      )}
      {slots.length === 0 ? (
        <EmptyState title="No meetings assigned">
          No meetings are assigned to this schedule.
        </EmptyState>
      ) : null}
      <div
        className="overflow-x-auto rounded-md border border-hairline bg-canvas focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
        role="region"
        aria-label={regionLabel}
        tabIndex={0}
      >
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `calc(${SPACING.xxl} * ${2.75 + Math.max(startTimes.length, 1) * 4})` }}>
          <caption className="sr-only">Weekly schedule with days from Saturday to Thursday as rows and meeting start times as columns, including days off.</caption>
          <thead>
            <tr className="border-b border-hairline bg-surface-hover">
              <th
                scope="col"
                className="px-4 py-3 text-caption font-medium text-muted"
                style={{ width: `calc(${SPACING.xxl} * 2.75)` }}
              >
                Day
              </th>
              {(startTimes.length ? startTimes : [null]).map((time) => (
                <th key={time ?? "empty"} scope="col" className="border-l border-hairline px-4 py-3 align-top text-sm font-medium tabular-nums text-ink">
                  {time ?? "—"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TIMETABLE_DAYS.map((day) => {
              const isDayOff = daysOff.includes(day);
              return (
                <tr key={day} className="border-b border-hairline last:border-b-0">
                  <th scope="row" className="bg-surface-hover px-4 py-3 align-top text-sm font-medium text-ink">
                    <span>{day}</span>
                    {isDayOff ? <span className="mt-1 block text-caption font-medium text-muted">Day off</span> : null}
                  </th>
                  {(startTimes.length ? startTimes : [null]).map((time) => {
                    const meetings = ordered.filter((slot) => slot.day === day && slot.startTime === time);
                    return (
                      <td
                        key={time ?? "empty"}
                        className={`border-l border-hairline p-2 align-top ${isDayOff ? "bg-surface-soft" : "bg-canvas"}`}
                        style={{ height: `calc(${SPACING.lg} * 3)` }}
                      >
                        <div className="space-y-2">
                          {meetings.map((slot, index) => (
                            <ScheduleSlotCard key={`${slot.courseCode}:${slot.slotId}:${index}`} slot={slot} lectureReviewTermId={lectureReviewTermId} />
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
