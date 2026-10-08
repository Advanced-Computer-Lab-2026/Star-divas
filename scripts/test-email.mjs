import nodemailer from "nodemailer";

// Sends one test message with the same Gmail settings the password-reset flow
// uses, so email delivery can be checked without the database or the app:
//   npm run test-email -- you@example.com

const user = process.env.SMTP_USER?.trim() ?? "";
// Gmail shows app passwords in four spaced groups; SMTP needs them without spaces.
const pass = process.env.SMTP_PASS?.replace(/\s+/g, "") ?? "";
const recipient = process.argv[2] ?? user;

if (!user || !pass) {
  console.error(
    "SMTP_USER and SMTP_PASS are empty in .env.local.\n" +
      "Set SMTP_USER to a Gmail address and SMTP_PASS to a Google app password\n" +
      "(myaccount.google.com/apppasswords, needs 2-Step Verification), then run this again."
  );
  process.exit(1);
}

try {
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  await transport.sendMail({
    from: `"GUC Advising" <${user}>`,
    to: recipient,
    subject: "GUC advising system: email test",
    text: "Email delivery works. Password-reset codes will be sent from this address.",
  });
  console.log(`Sent a test email from ${user} to ${recipient}. Check the inbox and spam folder.`);
} catch (error) {
  const code = error && typeof error === "object" ? error.code : undefined;
  if (code === "EAUTH") {
    console.error(
      "Gmail rejected the login. SMTP_PASS must be a 16-character Google app password,\n" +
        "not the normal account password, and SMTP_USER must be that same account."
    );
  } else if (["ESOCKET", "ETIMEDOUT", "ECONNECTION", "EDNS"].includes(code)) {
    console.error("Could not reach smtp.gmail.com. Check the internet connection or try another network.");
  } else {
    console.error("The email was not sent:", error instanceof Error ? error.message : error);
  }
  process.exit(1);
}
