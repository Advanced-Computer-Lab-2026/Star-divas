import { createHash } from "node:crypto";
import { dateOnlyToUtcDate, dateToDateOnly, isDeadlinePassed } from "@/utils/termDates";

export function normalizeInstructor(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function instructorId(alias: string) {
  return createHash("sha256").update("guc-professor:").update(normalizeInstructor(alias)).digest("hex").slice(0, 32);
}

export function instructorDisplayName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name.includes("@")) return name;
  return name.split("@")[0].split(/[._-]+/).filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1)).join(" ") || "Instructor";
}

export function reviewWindow(teachingEnd: Date | undefined, now: Date) {
  if (!(teachingEnd instanceof Date) || Number.isNaN(teachingEnd.getTime())) {
    return { isOpen: false, opensOn: null };
  }
  const nextDay = dateOnlyToUtcDate(dateToDateOnly(teachingEnd));
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return { isOpen: isDeadlinePassed(teachingEnd, now), opensOn: dateToDateOnly(nextDay) };
}
