const CAIRO_TIME_ZONE = "Africa/Cairo";

export function cairoDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  const year = part("year");
  const month = part("month");
  const day = part("day");

  if (!year || !month || !day) {
    throw new Error("Unable to determine the current date in Cairo");
  }

  return `${year}-${month}-${day}`;
}

export function dateOnlyToUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function dateToDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function isDeadlinePassed(deadline: Date, now = new Date()): boolean {
  return cairoDateString(now) > dateToDateOnly(deadline);
}

export interface DatedTermLike {
  /** `YYYY-MM-DD` date-only value. */
  termStart?: string;
  /** `YYYY-MM-DD` date-only value. */
  termEnd?: string;
}

/**
 * Picks the term a form should start on: the current term (today in Cairo between
 * its start and end), else the nearest upcoming term, else the most recent past term.
 * Falls back to the first term when no term carries dates.
 */
export function pickDefaultTerm<T extends DatedTermLike>(
  terms: readonly T[],
  now = new Date()
): T | undefined {
  const today = cairoDateString(now);
  const dated = terms.flatMap((term) =>
    term.termStart && term.termEnd
      ? [{ term, start: term.termStart.slice(0, 10), end: term.termEnd.slice(0, 10) }]
      : []
  );
  if (dated.length === 0) return terms[0];

  const current = dated
    .filter(({ start, end }) => start <= today && today <= end)
    .sort((left, right) => right.start.localeCompare(left.start))[0];
  if (current) return current.term;

  const upcoming = dated
    .filter(({ start }) => start > today)
    .sort((left, right) => left.start.localeCompare(right.start))[0];
  if (upcoming) return upcoming.term;

  return [...dated].sort((left, right) => right.end.localeCompare(left.end))[0].term;
}

export function cairoDayUtcRange(now = new Date()): {
  start: Date;
  end: Date;
} {
  const date = cairoDateString(now);
  return {
    start: new Date(`${date}T00:00:00.000Z`),
    end: new Date(`${date}T23:59:59.999Z`),
  };
}
