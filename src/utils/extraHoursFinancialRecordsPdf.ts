import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COLORS } from "@/constants";
import type { ExtraHoursFinancialRecord } from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime } from "@/utils/format.utils";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_HEIGHT = 13;

function colorFromHex(hex: string) {
  const value = hex.replace("#", "");
  return rgb(
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  );
}

function safePdfText(value: string): string {
  return value
    .replaceAll("–", "-")
    .replaceAll("·", "-")
    .normalize("NFKD")
    .replace(/[^\x20-\xFF]/g, "?");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = safePdfText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function recordFields(record: ExtraHoursFinancialRecord): [string, string][] {
  return [
    ["Student", `${record.student.fullName} (${record.student.studentId})`],
    ["Extra-hours request", `${record.request.id} - ${record.request.requestedHours} hours`],
    ["Amount", `${record.currency} ${record.amount.toFixed(2)}`],
    ["Settlement option", record.settlementOption],
    ["Transaction or deferred-charge reference", record.referenceNumber],
    ["Installment period", record.installmentPeriod ?? "N/A"],
    ["Record type", record.recordType],
    ["Status", record.status],
    ["Relevant date (Cairo)", formatCairoDateTime(record.createdAt)],
    ["Reversal reason", record.reversalReason ?? "N/A"],
    ["Reversed by account", record.reversedBy ?? "N/A"],
    ["Reversed at (Cairo)", record.reversedAt ? formatCairoDateTime(record.reversedAt) : "N/A"],
    ["Record ID", record.id],
  ];
}

export async function createExtraHoursFinancialRecordsPdf(
  records: ExtraHoursFinancialRecord[],
  generatedAt = new Date(),
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle("Extra-hours financial records");
  document.setSubject("Filtered extra-hours financial records");
  document.setAuthor("GUC Advising");

  const regular = await document.embedFont(StandardFonts.Helvetica);
  const medium = await document.embedFont(StandardFonts.HelveticaBold);
  const ink = colorFromHex(COLORS.ink);
  const body = colorFromHex(COLORS.body);
  const muted = colorFromHex(COLORS.muted);
  const hairline = colorFromHex(COLORS.hairline);
  let page: PDFPage = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const drawHeader = (continued: boolean) => {
    page.drawText(continued ? "Extra-hours financial records (continued)" : "Extra-hours financial records", {
      x: MARGIN,
      y,
      size: 18,
      font: medium,
      color: ink,
    });
    y -= 26;
    if (!continued) {
      page.drawText(`Records: ${records.length}`, { x: MARGIN, y, size: 10, font: regular, color: body });
      y -= LINE_HEIGHT;
      page.drawText(`Generated: ${generatedAt.toISOString()}`, { x: MARGIN, y, size: 8, font: regular, color: muted });
      y -= 20;
    }
  };

  const addPage = () => {
    page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
    drawHeader(true);
  };

  const ensureSpace = (height: number) => {
    if (y - height >= MARGIN) return;
    addPage();
  };

  const addField = (label: string, value: string) => {
    const labelText = `${label}:`;
    const labelSize = 8;
    const valueSize = 9;
    const labelWidth = medium.widthOfTextAtSize(labelText, labelSize) + 8;
    const lines = wrapText(value, regular, valueSize, CONTENT_WIDTH - labelWidth);
    ensureSpace(lines.length * LINE_HEIGHT);
    lines.forEach((line, index) => {
      page.drawText(index === 0 ? labelText : "", {
        x: MARGIN,
        y,
        size: labelSize,
        font: medium,
        color: muted,
      });
      page.drawText(line, {
        x: MARGIN + labelWidth,
        y,
        size: valueSize,
        font: regular,
        color: body,
      });
      y -= LINE_HEIGHT;
    });
  };

  drawHeader(false);
  if (records.length === 0) {
    page.drawText("No records match the applied search and filters.", {
      x: MARGIN,
      y,
      size: 10,
      font: regular,
      color: body,
    });
  }

  for (const record of records) {
    ensureSpace(22);
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 1,
      color: hairline,
    });
    y -= 17;
    recordFields(record).forEach(([label, value]) => addField(label, value));
    y -= 10;
  }

  return document.save({ useObjectStreams: false });
}
