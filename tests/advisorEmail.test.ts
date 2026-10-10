import assert from "node:assert/strict";
import test from "node:test";
import nodemailer, { type Transporter } from "nodemailer";
import { advisorEmailConfigured, sendAdvisorMembershipEmail } from "@/lib/advisor-email";

test("advisor email configuration uses the existing SMTP credentials", () => {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  try {
    process.env.SMTP_USER = "sender@example.test";
    process.env.SMTP_PASS = "abcd efgh ijkl mnop";
    assert.equal(advisorEmailConfigured(), true);
    process.env.SMTP_PASS = "   ";
    assert.equal(advisorEmailConfigured(), false);
  } finally {
    if (user === undefined) delete process.env.SMTP_USER; else process.env.SMTP_USER = user;
    if (pass === undefined) delete process.env.SMTP_PASS; else process.env.SMTP_PASS = pass;
  }
});

for (const added of [true, false]) {
  test(`advisor ${added ? "addition" : "removal"} email carries the recipient and correct action`, async () => {
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const original = transport.sendMail.bind(transport);
    let message = "";
    transport.sendMail = (async (options: Parameters<Transporter["sendMail"]>[0]) => {
      const result = await original(options);
      message = String(result.message);
      return result;
    }) as typeof transport.sendMail;
    const id = await sendAdvisorMembershipEmail({ id: "event-1", recipientEmail: "advisor@guc.edu.eg", recipientName: "Test Advisor", added }, transport);
    const email = JSON.parse(message);
    assert.equal(email.to[0].address, "advisor@guc.edu.eg");
    assert.match(email.text, /Dear Test Advisor/);
    assert.ok(email.text.includes(added ? "added to" : "removed from"));
    assert.ok(email.subject.includes(added ? "advisor added" : "advisor removed"));
    assert.ok(id);
  });
}

test("SMTP failures propagate so the membership service can retain a pending email", async () => {
  const transport = { sendMail: async () => { throw new Error("SMTP rejected"); } } as unknown as Transporter;
  await assert.rejects(sendAdvisorMembershipEmail({ id: "event-2", recipientEmail: "advisor@guc.edu.eg", recipientName: "Advisor", added: true }, transport), /SMTP rejected/);
});
