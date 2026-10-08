import { NextResponse } from "next/server";
import {
  authErrorResponse,
  authService,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/authApi";
import { passwordResetConfirmSchema } from "@/validators/auth.validator";

export async function POST(request: Request) {
  const parsed = passwordResetConfirmSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);

  try {
    await authService.confirmPasswordReset(parsed.data);
    return NextResponse.json({ message: "Password updated. Log in with your new password." });
  } catch (error) {
    return authErrorResponse(error);
  }
}
