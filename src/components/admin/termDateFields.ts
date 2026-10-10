export const TERM_DATE_FIELDS = [
  { key: "termStart", label: "Term starts" },
  { key: "termEnd", label: "Term ends" },
  { key: "teachingStart", label: "Teaching starts" },
  { key: "teachingEnd", label: "Teaching ends" },
  { key: "advisingDeadline", label: "Advising deadline" },
  { key: "swapDeadline", label: "Whole-schedule swap deadline" },
] as const;

export type TermDateKey = (typeof TERM_DATE_FIELDS)[number]["key"];

export const TERM_DATE_PLACEHOLDER = "DD/MM/YYYY";
export const TERM_DATE_ERROR = "Enter a valid date as DD/MM/YYYY";

/** Keeps up to eight digits and inserts "/" separators as DD/MM/YYYY. */
export function formatTermDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Returns YYYY-MM-DD for a real calendar date typed as DD/MM/YYYY, otherwise null. */
export function termDateToIso(display: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(display);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1000 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${yyyy}-${mm}-${dd}`;
}

export function isoToTermDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}
