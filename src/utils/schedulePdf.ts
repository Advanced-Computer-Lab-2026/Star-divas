import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COLORS, TIMETABLE_DAYS } from "@/constants";
import type { WeeklySchedule } from "@/types/schedule.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_HEIGHT = 16;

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

export async function createSchedulePdf(schedule: WeeklySchedule): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle(`Schedule ${schedule.student.studentId} ${schedule.term.academicYear} ${schedule.term.season}`);
  document.setSubject(`${schedule.student.fullName} processed weekly schedule`);
  document.setAuthor("GUC Advising");

  const regular = await document.embedFont(StandardFonts.Helvetica);
  const medium = await document.embedFont(StandardFonts.HelveticaBold);
  const ink = colorFromHex(COLORS.ink);
  const body = colorFromHex(COLORS.body);
  const muted = colorFromHex(COLORS.muted);
  const hairline = colorFromHex(COLORS.hairline);
  let page: PDFPage = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (height: number) => {
    if (y - height >= MARGIN) return;
    page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };

  const addLine = (
    text: string,
    options: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; gapAfter?: number; indent?: number } = {},
  ) => {
    const font = options.font ?? regular;
    const size = options.size ?? 10;
    const indent = options.indent ?? 0;
    const lines = wrapText(text, font, size, CONTENT_WIDTH - indent);
    ensureSpace(lines.length * LINE_HEIGHT + (options.gapAfter ?? 0));
    for (const line of lines) {
      page.drawText(line, {
        x: MARGIN + indent,
        y,
        size,
        font,
        color: options.color ?? body,
      });
      y -= LINE_HEIGHT;
    }
    y -= options.gapAfter ?? 0;
  };

  addLine("GUC Processed Schedule", { font: medium, size: 20, color: ink, gapAfter: 8 });
  addLine(`${schedule.student.fullName} (${schedule.student.studentId})`, { font: medium, size: 12, color: ink });
  addLine(`${schedule.term.season} ${schedule.term.academicYear}`, { color: muted });
  addLine(
    `Study group: ${schedule.studyGroup ?? "Not assigned"} - Schedule version: ${schedule.version} - Status: Processed`,
    { color: muted, gapAfter: 8 },
  );

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 1,
    color: hairline,
  });
  y -= 20;

  addLine("Registered courses", { font: medium, size: 13, color: ink, gapAfter: 4 });
  for (const course of schedule.registeredCourses ?? []) {
    addLine(`${course.courseCode} - ${course.courseName} (${course.creditHours} credit hours)`, { indent: 8 });
  }
  addLine(`Total registered credit hours: ${schedule.totalRegisteredCreditHours ?? 0}`, {
    font: medium,
    color: ink,
    gapAfter: 12,
  });

  addLine("Weekly timetable", { font: medium, size: 13, color: ink, gapAfter: 4 });
  for (const day of TIMETABLE_DAYS) {
    const meetings = schedule.slots.filter((slot) => slot.day === day);
    addLine(day, { font: medium, size: 11, color: ink });
    if (meetings.length === 0) {
      addLine("Day off", { color: muted, indent: 8, gapAfter: 4 });
      continue;
    }
    for (const meeting of meetings) {
      addLine(
        `${meeting.startTime}-${meeting.endTime} - ${meeting.courseCode} - ${meeting.courseName} - ${humanizeLabel(meeting.type)} - Room ${meeting.room}`,
        { indent: 8 },
      );
    }
    y -= 4;
  }

  addLine(`Generated: ${formatCairoDateTime(new Date())} (Cairo)`, { size: 8, color: muted });
  return document.save({ useObjectStreams: false });
}
