import type {
  ExtraHoursFinancialRecordExportQuery,
  ExtraHoursFinancialRecordCursorFilters,
  ExtraHoursFinancialRecordQuery,
} from "@/types/extraHoursFinancialRecord.types";

export type ExtraHoursFinancialRecordSearchCondition =
  | { studentId: string }
  | { extraHoursRequestId: string }
  | { referenceNumber: { $regex: string; $options: "i" } };

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildExtraHoursFinancialRecordSearchConditions(
  search: string,
): ExtraHoursFinancialRecordSearchCondition[] {
  return [
    { studentId: search },
    { referenceNumber: { $regex: escapeRegex(search), $options: "i" } },
    ...(/^[a-f0-9]{24}$/i.test(search) ? [{ extraHoursRequestId: search }] : []),
  ];
}

export function extraHoursFinancialRecordFilterKey(query: ExtraHoursFinancialRecordQuery): string {
  return JSON.stringify(extraHoursFinancialRecordCursorFilters(query));
}

export function extraHoursFinancialRecordCursorFilters(
  query: Pick<ExtraHoursFinancialRecordExportQuery, "fromDate" | "toDate" | "settlementOption" | "status">,
): ExtraHoursFinancialRecordCursorFilters {
  return {
    fromDate: query.fromDate ?? null,
    toDate: query.toDate ?? null,
    settlementOption: query.settlementOption ?? null,
    status: query.status ?? null,
  };
}

function cairoLocalDateAsUtc(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second),
  );
}

function cairoMidnightUtc(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const desiredLocalTime = Date.UTC(year, month - 1, day);
  let timestamp = desiredLocalTime;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const displayedLocalTime = cairoLocalDateAsUtc(new Date(timestamp));
    const adjustment = desiredLocalTime - displayedLocalTime;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }
  return new Date(timestamp);
}

export function cairoDateRange(
  fromDate?: string,
  toDate?: string,
): { $gte?: Date; $lt?: Date } | undefined {
  if (!fromDate && !toDate) return undefined;
  const range: { $gte?: Date; $lt?: Date } = {};
  if (fromDate) range.$gte = cairoMidnightUtc(fromDate);
  if (toDate) {
    const [year, month, day] = toDate.split("-").map(Number);
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
    range.$lt = cairoMidnightUtc(nextDay);
  }
  return range;
}
