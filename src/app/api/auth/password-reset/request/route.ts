import { NextResponse } from "next/server";
import {
  authErrorResponse,
  authService,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/authApi";
import { passwordResetRequestSchema } from "@/validators/auth.validator";

export async function POST(request: Request) {
  const parsed = passwordResetRequestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);

  try {
    await authService.requestPasswordReset(parsed.data);
    // Same answer whether or not the account exists.
    return NextResponse.json({
      message: "If an active account uses this email, a one-time password was sent to it.",
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
