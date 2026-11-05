import type { ExtraHoursFinancialRecord } from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime } from "@/utils/format.utils";

const CSV_COLUMNS = [
  "Student name",
  "Student ID",
  "Extra-hours request ID",
  "Requested hours",
  "Amount",
  "Currency",
  "Settlement option",
  "Transaction or deferred-charge reference",
  "Installment period",
  "Record type",
  "Status",
  "Relevant date (Cairo)",
  "Reversal reason",
  "Reversed by account",
  "Reversed at (Cairo)",
] as const;

function protectSpreadsheetFormula(value: string): string {
  return /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function csvCell(value: string | number | null): string {
  const text = protectSpreadsheetFormula(value === null ? "" : String(value));
  return `"${text.replaceAll("\"", "\"\"")}"`;
}

function csvRow(values: readonly (string | number | null)[]): string {
  return values.map(csvCell).join(",");
}

export function createExtraHoursFinancialRecordsCsv(records: ExtraHoursFinancialRecord[]): string {
  const rows = [
    csvRow(CSV_COLUMNS),
    ...records.map(record => csvRow([
      record.student.fullName,
      record.student.studentId,
      record.request.id,
      record.request.requestedHours,
      record.amount.toFixed(2),
      record.currency,
      record.settlementOption,
      record.referenceNumber,
      record.installmentPeriod,
      record.recordType,
      record.status,
      formatCairoDateTime(record.createdAt),
      record.reversalReason,
      record.reversedBy,
      record.reversedAt ? formatCairoDateTime(record.reversedAt) : null,
    ])),
  ];
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
