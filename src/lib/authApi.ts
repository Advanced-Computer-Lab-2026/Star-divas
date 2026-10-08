import { NextResponse } from "next/server";
import { DatabaseConnectionError } from "@/lib/db";
import { describeMailError, sendPasswordResetOtpEmail } from "@/lib/mailer";
import { userRepository } from "@/repositories/user.repository";
import { AuthError, AuthService } from "@/services/auth.service";

export const authService = new AuthService({
  users: userRepository,
  sendOtpEmail: (input) => sendPasswordResetOtpEmail(input),
  describeSendError: describeMailError,
});

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function validationErrorResponse(issues: Array<{ message: string }>) {
  return NextResponse.json(
    { error: issues[0]?.message ?? "Invalid request" },
    { status: 400 }
  );
}

export function authErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("Auth API error:", error);
  if (
    error instanceof DatabaseConnectionError ||
    (error instanceof Error && error.name === "MongooseServerSelectionError")
  ) {
    return NextResponse.json(
      { error: "We can't reach the university records right now. Please try again in a few minutes." },
      { status: 503 }
    );
  }
  return NextResponse.json(
    { error: "Something went wrong on our side. Please try again." },
    { status: 500 }
  );
}
