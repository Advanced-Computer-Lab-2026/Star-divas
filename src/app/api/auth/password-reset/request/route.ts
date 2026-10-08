import { NextResponse } from "next/server";
import {
  authErrorResponse,
  authService,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/authApi";
import { mailerConfigured } from "@/lib/mailer";
import { passwordResetRequestSchema } from "@/validators/auth.validator";

export async function POST(request: Request) {
  const parsed = passwordResetRequestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);

  try {
    await authService.requestPasswordReset(parsed.data);
    // Same answer whether or not the account exists.
    return NextResponse.json({
      message: "If an active account uses this email, a one-time password was sent to it.",
      // Development only: explains why no email arrives on an unconfigured machine.
      devNote:
        process.env.NODE_ENV !== "production" && !mailerConfigured()
          ? "Email sending is not set up on this computer (SMTP_USER and SMTP_PASS are empty in .env.local), so no email was sent. The code was printed in the terminal running the app."
          : undefined,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
