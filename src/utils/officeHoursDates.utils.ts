import { OFFICE_HOURS_MAX_OCCURRENCES } from "@/constants/officeHours";
import { dateOnlyToUtcDate, dateToDateOnly } from "@/utils/termDates";

const DAY = 24 * 60 * 60 * 1000;
const cairoClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Cairo",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function localClock(instant: Date): string {
  const parts = Object.fromEntries(cairoClock.formatToParts(instant).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/** Returns null for a skipped or ambiguous local time at a DST transition. */
export function cairoOfficeHoursInstant(date: string, time: string): Date | null {
  const wallClock = `${date}T${time}:00`;
  const asUtc = Date.parse(`${wallClock}Z`);
  const offsets = new Set([asUtc - DAY, asUtc, asUtc + DAY].map((instant) =>
    Date.parse(`${localClock(new Date(instant))}Z`) - instant
  ));
  const candidates = [...offsets].map((offset) => new Date(asUtc - offset))
    .filter((candidate) => localClock(candidate) === wallClock);
  return candidates.length === 1 ? candidates[0] : null;
}

export function officeHoursWeeklyDates(date: string, until: string): string[] | null {
  const start = dateOnlyToUtcDate(date).getTime();
  const end = dateOnlyToUtcDate(until).getTime();
  const count = Math.floor((end - start) / (7 * DAY)) + 1;
  if (count < 1 || count > OFFICE_HOURS_MAX_OCCURRENCES) return null;
  return Array.from({ length: count }, (_, index) => dateToDateOnly(new Date(start + index * 7 * DAY)));
}
