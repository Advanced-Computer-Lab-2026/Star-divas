import { NextResponse } from "next/server";
import {
  authErrorResponse,
  authService,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/authApi";
import {
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";
import { loginSchema } from "@/validators/auth.validator";

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);

  try {
    const { user, sessionIssuedAt } = await authService.login(parsed.data);
    const expiresAt = new Date(sessionIssuedAt + SESSION_MAX_AGE_SECONDS * 1000);
    const response = NextResponse.json({ user });
    response.cookies.set({
      ...sessionCookieOptions(),
      value: createSessionToken(
        user.id,
        expiresAt,
        undefined,
        user.role,
        sessionIssuedAt
      ),
    });
    return response;
  } catch (error) {
    return authErrorResponse(error);
  }
}
