import type { Transporter } from "nodemailer";
import { mailerConfigured, sendSmtpEmail } from "@/lib/mailer";

export function advisorEmailConfigured() {
  return mailerConfigured();
}

export async function sendAdvisorMembershipEmail(input: {
  id: string; recipientEmail: string; recipientName: string; added: boolean;
}, transport?: Transporter) {
  return sendSmtpEmail({
    to: input.recipientEmail,
    subject: `GUC advising system: ${input.added ? "advisor added" : "advisor removed"}`,
    text: `Dear ${input.recipientName},\n\nYou have been ${input.added ? "added to" : "removed from"} the GUC advising system by a coordinator. Your previous advising activity remains preserved.\n\nGUC Advising`,
  }, transport);
}
