export function advisorEmailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.ADVISOR_EMAIL_FROM;
}

export async function sendAdvisorMembershipEmail(input: {
  id: string; recipientEmail: string; recipientName: string; added: boolean;
}) {
  if (!advisorEmailConfigured()) throw new Error("Advisor email delivery is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json", "Idempotency-Key": `advisor-membership/${input.id}`,
    },
    body: JSON.stringify({
      from: process.env.ADVISOR_EMAIL_FROM, to: [input.recipientEmail],
      subject: `GUC advising system: ${input.added ? "advisor added" : "advisor removed"}`,
      text: `Dear ${input.recipientName},\n\nYou have been ${input.added ? "added to" : "removed from"} the GUC advising system by a coordinator. Your previous advising activity remains preserved.\n\nGUC Advising`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Email provider did not accept the message");
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("id" in payload) || typeof payload.id !== "string") throw new Error("Invalid email provider response");
  return payload.id;
}
