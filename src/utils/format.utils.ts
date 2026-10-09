import type { TranscriptSeason } from "@/constants";

const CAIRO = "Africa/Cairo";

/** "6 Oct 2026, 12:15" in Cairo time; the one date-time format for every UI. */
export function formatCairoDateTime(value: string | Date): string {
  return new Date(value).toLocaleString("en-GB", { timeZone: CAIRO, dateStyle: "medium", timeStyle: "short" });
}

/** "6 Oct 2026" in Cairo time. */
export function formatCairoDate(value: string | Date): string {
  return new Date(value).toLocaleDateString("en-GB", { timeZone: CAIRO, dateStyle: "medium" });
}

/** camelCase or snake_case enum value to a sentence-case label: "readyForStudentReview" → "Ready for student review". */
export function humanizeLabel(value?: string | null): string {
  if (!value) return "—";
  const spaced = value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const SEASON_LABELS: Record<TranscriptSeason, string> = {
  Winter: "Winter",
  Spring: "Spring",
  Summer: "Summer",
  firstMakeup: "First makeup",
  secondMakeup: "Second makeup",
};

export function formatSeason(value: string): string {
  return SEASON_LABELS[value as TranscriptSeason] ?? humanizeLabel(value);
}
