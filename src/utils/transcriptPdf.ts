import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { TRANSCRIPT_SEASONS } from "@/constants";
import type { FullTranscriptResponse, TranscriptResponse } from "@/types/academicHistory.types";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const LINE_HEIGHT = 18;

function displaySeason(season: string): string {
  if (season === "firstMakeup") return "First Makeup";
  if (season === "secondMakeup") return "Second Makeup";
  return season;
}

/** One academic year, or every attended year (newest first) when given the full transcript. */
export async function createTranscriptPdf(
  transcript: TranscriptResponse | FullTranscriptResponse
): Promise<Uint8Array> {
  const years = "years" in transcript
    ? transcript.years
    : [{ academicYear: transcript.academicYear, seasons: transcript.seasons }];
  const yearLabel = "years" in transcript ? "all years" : transcript.academicYear;
  const document = await PDFDocument.create();
  document.setTitle(
    `Transcript ${transcript.student.studentId} ${yearLabel}`
  );
  document.setSubject(
    `${transcript.student.fullName} academic transcript for ${yearLabel}`
  );
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const medium = await document.embedFont(StandardFonts.HelveticaBold);
  const monospace = await document.embedFont(StandardFonts.Courier);
  let page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const addLine = (
    text: string,
    options: { font?: PDFFont; size?: number; gapAfter?: number } = {}
  ) => {
    const safeText = text
      .replaceAll("–", "-")
      .normalize("NFKD")
      .replace(/[^\x20-\xFF]/g, "?");
    const size = options.size ?? 10;
    if (y < MARGIN + LINE_HEIGHT) {
      page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
    page.drawText(safeText, {
      x: MARGIN,
      y,
      size,
      font: options.font ?? regular,
      color: rgb(0.094, 0.114, 0.149),
      maxWidth: PAGE_WIDTH - MARGIN * 2,
    });
    y -= LINE_HEIGHT + (options.gapAfter ?? 0);
  };

  addLine("GUC Academic Transcript", {
    font: medium,
    size: 20,
    gapAfter: 8,
  });
  addLine(`${transcript.student.fullName} (${transcript.student.studentId})`, {
    font: medium,
    size: 12,
  });
  const gpaLabel =
    typeof transcript.student.gpa === "number"
      ? transcript.student.gpa.toFixed(2)
      : "N/A";
  addLine(
    `Major: ${transcript.student.major}   Academic year: ${yearLabel}   Cumulative GPA: ${gpaLabel}`,
    { gapAfter: 10 }
  );

  for (const year of years) {
    if (years.length > 1) addLine(year.academicYear, { font: medium, size: 15, gapAfter: 4 });
    for (const season of TRANSCRIPT_SEASONS) {
      const entries = year.seasons[season];
      if (entries.length === 0) continue;

      addLine(displaySeason(season), { font: medium, size: 13, gapAfter: 2 });
      addLine("Course             Title                              Grade   Credits", {
        font: monospace,
        size: 9,
      });

      for (const entry of entries) {
        const title =
          entry.title.length > 32
            ? `${entry.title.slice(0, 29)}...`
            : entry.title;
        const credits =
          entry.creditHours === null ? "N/A" : String(entry.creditHours);
        addLine(
          `${entry.code.padEnd(18)} ${title.padEnd(34)} ${entry.grade.padEnd(7)} ${credits}`,
          { font: monospace, size: 9 }
        );
      }
      y -= 8;
    }
  }

  addLine(`Generated: ${new Date().toISOString()}`, {
    size: 8,
  });

  return document.save({ useObjectStreams: false });
}
