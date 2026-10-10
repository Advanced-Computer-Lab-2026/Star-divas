import { NextResponse } from "next/server";
import { LOGIN_PATH } from "@/constants/auth";
import { revokeSessionsFromRequest } from "@/lib/auth";
import { authErrorResponse } from "@/lib/authApi";
import { sessionCookieOptions } from "@/lib/session";

/**
 * Fallback sign-out: revokes the account's sessions when the cookie is still
 * valid, then always clears the cookie and returns the browser to the login page.
 */
export async function GET(request: Request) {
  try {
    await revokeSessionsFromRequest(request);
  } catch (error) {
    console.error("Session revocation failed during sign-out:", error);
  }
  const response = NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  response.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return response;
}

/**
 * Signs the account out on every device. If the revocation cannot be stored the
 * cookie is kept, so the GET fallback can retry before clearing it.
 */
export async function POST(request?: Request) {
  if (request) {
    try {
      await revokeSessionsFromRequest(request);
    } catch (error) {
      const failed = authErrorResponse(error);
      failed.headers.set("Cache-Control", "no-store");
      return failed;
    }
  }
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return response;
}
