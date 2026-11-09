/**
 * File overview: Requirement 126 CSV and PDF files for the displayed schedule
 * activity history (every entry matching the active filters and search).
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COLORS, SCHEDULE_HISTORY_ACTION_LABELS } from "@/constants";
import type { ScheduleActivityEntryDTO } from "@/types/scheduleActivity.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

const COLUMNS = [
  "Date and time (Cairo)",
  "Student ID",
  "Action",
  "Schedule version",
  "Staff full name",
  "Staff GUC email",
  "Staff role",
  "Reopening reason",
] as const;

function entryValues(entry: ScheduleActivityEntryDTO): string[] {
  return [
    formatCairoDateTime(entry.occurredAt),
    entry.studentId,
    SCHEDULE_HISTORY_ACTION_LABELS[entry.action],
    entry.scheduleVersion === null ? "Not recorded" : String(entry.scheduleVersion),
    entry.staff?.fullName ?? "Not recorded",
    entry.staff?.email || "Not recorded",
    entry.staff?.role ? humanizeLabel(entry.staff.role) : "Not recorded",
    entry.action === "reopenSchedule" ? entry.reopeningReason ?? "Not recorded" : "",
  ];
}

/** Spreadsheet apps run cells starting with = + - @ as formulas. */
function protectFormula(value: string): string {
  return /^[\u0000- ]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function csvRow(values: readonly string[]): string {
  return values.map((value) => `"${protectFormula(value).replaceAll("\"", "\"\"")}"`).join(",");
}

export function createScheduleActivityCsv(entries: ScheduleActivityEntryDTO[]): string {
  // BOM so Excel opens UTF-8 names correctly.
  return `﻿${[csvRow(COLUMNS), ...entries.map((entry) => csvRow(entryValues(entry)))].join("\r\n")}\r\n`;
}

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const MARGIN = 36;
const FONT_SIZE = 8;
const LINE_HEIGHT = 11;
// Relative widths for the eight columns; they fill the printable width.
const WEIGHTS = [1.25, 0.8, 0.75, 0.65, 1.4, 1.75, 0.85, 2.3];
const TOTAL_WEIGHT = WEIGHTS.reduce((sum, weight) => sum + weight, 0);
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const WIDTHS = WEIGHTS.map((weight) => (weight / TOTAL_WEIGHT) * CONTENT_WIDTH);

function color(hex: string) {
  const value = hex.replace("#", "");
  return rgb(...[0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16) / 255) as [number, number, number]);
}

/** Standard PDF fonts cover Latin-1 only. */
function pdfText(value: string): string {
  return value.replaceAll("–", "-").replaceAll("·", "-").normalize("NFKD").replace(/[^\x20-\xFF]/g, "?");
}

function wrap(text: string, font: PDFFont, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of pdfText(text).split(/\s+/).filter(Boolean)) {
    let piece = word;
    // Break very long words such as email addresses.
    while (font.widthOfTextAtSize(piece, FONT_SIZE) > maxWidth) {
      let cut = piece.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(piece.slice(0, cut), FONT_SIZE) > maxWidth) cut -= 1;
      if (line) { lines.push(line); line = ""; }
      lines.push(piece.slice(0, cut));
      piece = piece.slice(cut);
    }
    const candidate = line ? `${line} ${piece}` : piece;
    if (line && font.widthOfTextAtSize(candidate, FONT_SIZE) > maxWidth) {
      lines.push(line);
      line = piece;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function createScheduleActivityPdf(
  entries: ScheduleActivityEntryDTO[],
  details: { generatedAt: Date; filterSummary: string },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Schedule activity history");
  pdf.setCreator("GUC Advising");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = color(COLORS.ink);
  const muted = color(COLORS.muted);
  const hairline = color(COLORS.hairline);

  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const drawHeaderRow = () => {
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      page.drawText(pdfText(column), { x, y, size: FONT_SIZE, font: bold, color: ink, maxWidth: WIDTHS[index] - 4 });
      x += WIDTHS[index];
    });
    y -= 6;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.75, color: hairline });
    y -= LINE_HEIGHT;
  };

  page.drawText("Schedule activity history", { x: MARGIN, y, size: 16, font: bold, color: ink });
  y -= 20;
  for (const line of [
    `Generated ${formatCairoDateTime(details.generatedAt)} (Cairo time) - ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`,
    details.filterSummary,
  ]) {
    page.drawText(pdfText(line), { x: MARGIN, y, size: 9, font: regular, color: muted, maxWidth: CONTENT_WIDTH });
    y -= 13;
  }
  y -= 8;
  drawHeaderRow();

  if (!entries.length) {
    page.drawText("No schedule activity matches these filters.", { x: MARGIN, y, size: FONT_SIZE + 1, font: regular, color: muted });
  }

  for (const entry of entries) {
    const cells = entryValues(entry).map((value, index) => wrap(value, regular, WIDTHS[index] - 6));
    const height = Math.max(...cells.map((lines) => lines.length)) * LINE_HEIGHT;
    if (y - height < MARGIN + 16) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      drawHeaderRow();
    }
    let x = MARGIN;
    cells.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        page.drawText(line, { x, y: y - lineIndex * LINE_HEIGHT, size: FONT_SIZE, font: regular, color: ink });
      });
      x += WIDTHS[index];
    });
    y -= height;
    page.drawLine({ start: { x: MARGIN, y: y + 4 }, end: { x: PAGE_WIDTH - MARGIN, y: y + 4 }, thickness: 0.4, color: hairline });
    y -= 6;
  }

  const pages = pdf.getPages();
  pages.forEach((current, index) => {
    current.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: PAGE_WIDTH - MARGIN - 60, y: MARGIN - 18, size: 8, font: regular, color: muted,
    });
  });
  return pdf.save();
}
