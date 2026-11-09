/**
 * File overview: Pure requirement 116 helpers that turn a processed schedule
 * into weekly recurring calendar events for the term's teaching period.
 */
import type { TimetableDay } from "@/constants/academic";
import { UNIVERSITY_TIME_ZONE } from "@/constants/calendar";
import type { CalendarEventInput, CalendarSyncSource } from "@/types/calendar.types";
import type { IScheduleSlot } from "@/types/slot.types";

const DAY_INDEX: Record<TimetableDay, number> = {
  Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Saturday: 6,
};
const DAY_ORDER: TimetableDay[] = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

/** First YYYY-MM-DD date on or after `startDate` that falls on `day`. */
export function firstDateOnOrAfter(startDate: string, day: TimetableDay): string {
  const date = new Date(`${startDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + ((DAY_INDEX[day] - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}

/** Minutes the university timezone is ahead of UTC at a given instant. */
function universityOffsetMinutes(instant: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: UNIVERSITY_TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(instant).find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!match) return 0;
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

/**
 * RFC 5545 requires UNTIL in UTC when the start has a timezone. This is the
 * last second of the teaching period's final day in Cairo, e.g. 20261231T215959Z.
 */
export function universityEndOfDayUntil(dateOnly: string): string {
  const wallClock = new Date(`${dateOnly}T23:59:59.000Z`);
  const utc = new Date(wallClock.getTime() - universityOffsetMinutes(wallClock) * 60_000);
  return utc.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function slotTypeLabel(type: IScheduleSlot["type"]): string {
  const value = String(type).toLowerCase();
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function bySchedulePosition(left: IScheduleSlot, right: IScheduleSlot): number {
  return DAY_ORDER.indexOf(left.day) - DAY_ORDER.indexOf(right.day)
    || left.startTime.localeCompare(right.startTime)
    || left.courseCode.localeCompare(right.courseCode);
}

/**
 * One weekly event per assigned meeting, starting on the first matching weekday
 * of the teaching period and repeating until its last day, in university time.
 */
export function buildCalendarEvents(source: CalendarSyncSource): CalendarEventInput[] {
  if (!source.schedule) return [];
  const { term } = source;
  const until = universityEndOfDayUntil(term.teachingEnd);
  const seen = new Set<string>();
  const events: CalendarEventInput[] = [];

  for (const slot of [...source.schedule.slots].sort(bySchedulePosition)) {
    const key = `${slot.courseCode}|${slot.slotId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const firstDate = firstDateOnOrAfter(term.teachingStart, slot.day);
    if (firstDate > term.teachingEnd) continue;

    const title = source.courseTitles.get(slot.courseCode)?.trim();
    const course = title ? `${slot.courseCode} ${title}` : slot.courseCode;
    const type = slotTypeLabel(slot.type);
    const instructors = (source.instructors.get(slot.courseCode) ?? []).map((name) => name.trim()).filter(Boolean);
    const description = [
      `Course: ${course}`,
      `Type: ${type}`,
      `Time: ${slot.day} ${slot.startTime}–${slot.endTime} (Cairo time)`,
      `Room: ${slot.room}`,
      ...(instructors.length ? [`Instructor: ${instructors.join(", ")}`] : []),
      `Term: ${term.season} ${term.academicYear}`,
      "Synced from GUC Advising.",
    ].join("\n");

    events.push({
      summary: `${course} · ${type}`,
      location: slot.room,
      description,
      start: { dateTime: `${firstDate}T${slot.startTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
      end: { dateTime: `${firstDate}T${slot.endTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
      recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${until}`],
      extendedProperties: { private: { gucAdvising: "schedule", courseCode: slot.courseCode, slotId: slot.slotId } },
    });
  }
  return events;
}
