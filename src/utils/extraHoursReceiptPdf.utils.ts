import { PDFDocument, StandardFonts } from "pdf-lib";
import type { ExtraHoursReceipt } from "@/types/extraHoursReceipt.types";
import { formatCairoDateTime } from "@/utils/format.utils";

/** ASCII fallback keeps stored labels safe with the built-in PDF font. */
const printable = (text: string) => text.normalize("NFKD").replace(/[–—]/g, "-").replace(/[^\x20-\x7e]/g, "?");
export async function createExtraHoursReceiptPdf(receipt: ExtraHoursReceipt): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const title = receipt.kind === "paid" ? "Extra-hours payment receipt" : "Deferred-payment confirmation";
  pdf.setTitle(title);
  pdf.setAuthor("University Schedule Management System");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  let page = pdf.addPage(), y = page.getHeight() - 50;
  const width = page.getWidth() - 100;
  function line(value: string, size = 12) {
    // Bound by glyph width, including unbroken transaction references.
    let remaining = printable(value);
    do {
      let end = remaining.length;
      while (end > 1 && font.widthOfTextAtSize(remaining.slice(0, end), size) > width) end--;
      if (y < 55) { page = pdf.addPage(); y = page.getHeight() - 50; }
      page.drawText(remaining.slice(0, end), { x: 50, y, size, font });
      y -= size + 8;
      remaining = remaining.slice(end);
    } while (remaining.length);
  }
  line(title, 18);
  line(receipt.kind === "paid" ? "Status: PAID" : "Status: DEFERRED - UNPAID / OUTSTANDING");
  line(`Student ID: ${receipt.studentId}`);
  line(`Request: ${receipt.requestId}`);
  line(`Term: ${receipt.season ?? "Academic term"} ${receipt.academicYear}`);
  line(`Transaction reference: ${receipt.reference}`);
  line(`Method: ${receipt.method === "gateway" ? "Paymob gateway" : receipt.method === "wallet" ? "Wallet" : "University installment"}`);
  line(`Confirmation date (Cairo): ${formatCairoDateTime(receipt.confirmedAt)}`);
  line(`${receipt.kind === "paid" ? "Amount paid" : "Amount due"}: EGP ${receipt.amount.toFixed(2)}`);
  if (receipt.installment) {
    line(`Related installment: ${receipt.installment.label}`);
    line(`Due date (Cairo): ${formatCairoDateTime(receipt.installment.dueAt)}`);
    line("This confirms an outstanding charge. It is not proof of payment.");
  }
  y -= 12;
  line("Approved course charges", 14);
  for (const course of receipt.courses) {
    line(`${course.code} - ${course.isRepeat ? "Repeated" : "New"} course`);
    line(`${course.creditHours} credit hours x EGP ${course.pricePerHour.toFixed(2)} = EGP ${course.subtotal.toFixed(2)}`);
  }
  line("Generated from the recorded settlement; downloading creates no charge.");
  return pdf.save();
}
