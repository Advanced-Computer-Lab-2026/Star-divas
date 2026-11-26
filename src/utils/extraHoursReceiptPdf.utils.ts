import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtraHoursReceipt } from "@/types/extraHoursReceipt.types";
import { COLORS } from "@/constants/design";
import { formatCairoDateTime } from "@/utils/format.utils";

const printable = (text: string) => text.normalize("NFKD").replace(/[–—]/g, "-").replace(/[^\x20-\x7e]/g, "?");
const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
/** Branded receipt uses immutable settlement evidence, never a fresh charge. */
export async function createExtraHoursReceiptPdf(receipt: ExtraHoursReceipt): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const title = receipt.kind === "paid" ? "Extra-hours payment receipt" : "Deferred-payment confirmation";
  pdf.setTitle(title); pdf.setAuthor("German University in Cairo — Schedule Management System");
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(await readFile(join(process.cwd(), "public/branding/guc-logo.png")));
  const ink = color(COLORS.ink), muted = color(COLORS.muted), rule = color(COLORS.hairline);
  let page = pdf.addPage(), y = 0;
  const margin = 48, width = page.getWidth() - margin * 2;
  function header() {
    const size = logo.scaleToFit(150, 60);
    page.drawImage(logo, { x: margin, y: page.getHeight() - 42 - size.height, width: size.width, height: size.height });
    page.drawText("STUDENT FINANCIAL SERVICES", { x: margin + 210, y: page.getHeight() - 58, size: 10, font: bold, color: muted });
    page.drawText("Extra-hours settlement", { x: margin + 210, y: page.getHeight() - 76, size: 10, font, color: muted });
    page.drawLine({ start: { x: margin, y: page.getHeight() - 116 }, end: { x: margin + width, y: page.getHeight() - 116 }, thickness: 1, color: rule });
    y = page.getHeight() - 148;
  }
  header();
  function space(required: number) { if (y - required < 70) { page = pdf.addPage(); header(); } }
  function line(value: string, size = 11, strong = false) {
    let remaining = printable(value); const face = strong ? bold : font;
    do {
      let end = remaining.length;
      while (end > 1 && face.widthOfTextAtSize(remaining.slice(0, end), size) > width) end--;
      space(size + 9); page.drawText(remaining.slice(0, end), { x: margin, y, size, font: face, color: ink });
      y -= size + 9; remaining = remaining.slice(end);
    } while (remaining.length);
  }
  line(title, 20, true);
  line(receipt.kind === "paid" ? "PAID — Payment confirmed" : "DEFERRED — UNPAID / OUTSTANDING", 12, true);
  y -= 10;
  line(`Student ID: ${receipt.studentId}`);
  line(`Academic term: ${receipt.season ?? "Academic term"} ${receipt.academicYear}`);
  line(`Request reference: ${receipt.requestId}`);
  line(`Transaction reference: ${receipt.reference}`);
  line(`Payment method: ${receipt.method === "gateway" ? "Paymob gateway" : receipt.method === "wallet" ? "Wallet" : "University installment"}`);
  line(`Confirmed (Cairo): ${formatCairoDateTime(receipt.confirmedAt)}`);
  if (receipt.installment) {
    line(`Installment: ${receipt.installment.label}`);
    line(`Due date (Cairo): ${formatCairoDateTime(receipt.installment.dueAt)}`);
    line("This confirms an outstanding charge. It is not proof of payment.", 10, true);
  }
  y -= 12; line("ITEMIZED COURSE CHARGES", 12, true);
  for (const course of receipt.courses) {
    space(66);
    page.drawLine({ start: { x: margin, y: y + 6 }, end: { x: margin + width, y: y + 6 }, thickness: 0.5, color: rule });
    y -= 8;
    line(`${course.code} | ${course.isRepeat ? "Repeated" : "New"} course`, 11, true);
    line(`${course.creditHours} credit hours x EGP ${course.pricePerHour.toFixed(2)} = EGP ${course.subtotal.toFixed(2)}`, 11);
  }
  space(65); y -= 8;
  page.drawRectangle({ x: margin, y: y - 30, width, height: 44, color: color(COLORS.surfaceSoft) });
  y -= 12; line(`${receipt.kind === "paid" ? "TOTAL PAID" : "TOTAL OUTSTANDING"}: EGP ${receipt.amount.toFixed(2)}`, 14, true);
  const pages = pdf.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: margin, y: 54 }, end: { x: margin + width, y: 54 }, thickness: 0.5, color: rule });
    sheet.drawText("Recorded settlement confirmation. Downloading creates no charge.", { x: margin, y: 38, size: 8, font, color: muted });
    sheet.drawText(`${index + 1} / ${pages.length}`, { x: margin + width - 30, y: 38, size: 8, font, color: muted });
  });
  return pdf.save();
}
