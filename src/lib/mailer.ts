import nodemailer, { type Transporter } from "nodemailer";
import { RESET_OTP_TTL_MINUTES } from "@/constants";

/** Gmail shows app passwords in four spaced groups; SMTP needs them without spaces. */
function smtpCredentials() {
  return {
    user: process.env.SMTP_USER?.trim() ?? "",
    pass: process.env.SMTP_PASS?.replace(/\s+/g, "") ?? "",
  };
}

export function mailerConfigured(): boolean {
  const { user, pass } = smtpCredentials();
  return !!user && !!pass;
}

function createMailTransport(): Transporter {
  return nodemailer.createTransport({ service: "gmail", auth: smtpCredentials() });
}

/** Shared SMTP delivery for transactional emails. */
export async function sendSmtpEmail(
  input: { to: string; subject: string; text: string },
  transport?: Transporter,
): Promise<string> {
  if (!transport && !mailerConfigured()) throw new Error("SMTP email delivery is not configured");
  const result = await (transport ?? createMailTransport()).sendMail({
    from: smtpCredentials().user || "no-reply@guc.edu.eg",
    ...input,
  });
  if (typeof result.messageId !== "string" || !result.messageId) {
    throw new Error("Email provider did not return a message ID");
  }
  return result.messageId;
}

/**
 * Emails the one-time password through Gmail SMTP (`SMTP_USER` + app password).
 * Without SMTP settings, local development prints the code to the server
 * console so the flow stays testable; production refuses to continue.
 */
export async function sendPasswordResetOtpEmail(
  input: { recipientEmail: string; recipientName: string; otp: string },
  transport?: Transporter
): Promise<void> {
  if (!transport && !mailerConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Password-reset email delivery is not configured");
    }
    console.info(
      `[password-reset] SMTP is not configured. Code for ${input.recipientEmail}: ${input.otp}`
    );
    return;
  }

  const sender = smtpCredentials().user || "no-reply@guc.edu.eg";
  await (transport ?? createMailTransport()).sendMail({
    from: sender,
    to: input.recipientEmail,
    subject: "GUC advising system: password reset code",
    text: `Dear ${input.recipientName},\n\nYour one-time password is ${input.otp}. It expires in ${RESET_OTP_TTL_MINUTES} minutes and can be used once.\n\nIf you did not request a password reset, you can ignore this email.\n\nGUC Advising`,
  });
}

/** Plain-language cause for the server log when Gmail refuses a message. */
export function describeMailError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === "EAUTH") {
    return "Gmail rejected SMTP_USER / SMTP_PASS. Use a Google app password (not the account password) and make sure 2-Step Verification is on.";
  }
  if (code === "ESOCKET" || code === "ETIMEDOUT" || code === "ECONNECTION" || code === "EDNS") {
    return "Could not reach smtp.gmail.com. Check the internet connection or a network that blocks SMTP.";
  }
  return "The email provider did not accept the message.";
}
