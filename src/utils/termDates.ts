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
