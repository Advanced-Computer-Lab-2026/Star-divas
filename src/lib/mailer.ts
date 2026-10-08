import nodemailer from "nodemailer";
import { RESET_OTP_TTL_MINUTES } from "@/constants";

export function mailerConfigured(): boolean {
  return !!process.env.SMTP_USER && !!process.env.SMTP_PASS;
}

/**
 * Emails the one-time password through Gmail SMTP (`SMTP_USER` + app password).
 * Without SMTP settings, local development prints the code to the server
 * console so the flow stays testable; production refuses to continue.
 */
export async function sendPasswordResetOtpEmail(input: {
  recipientEmail: string;
  recipientName: string;
  otp: string;
}): Promise<void> {
  if (!mailerConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Password-reset email delivery is not configured");
    }
    console.info(
      `[password-reset] SMTP is not configured. Code for ${input.recipientEmail}: ${input.otp}`
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: `"GUC Advising" <${process.env.SMTP_USER}>`,
    to: input.recipientEmail,
    subject: "GUC advising system: password reset code",
    text: `Dear ${input.recipientName},\n\nYour one-time password is ${input.otp}. It expires in ${RESET_OTP_TTL_MINUTES} minutes and can be used once.\n\nIf you did not request a password reset, you can ignore this email.\n\nGUC Advising`,
  });
}
