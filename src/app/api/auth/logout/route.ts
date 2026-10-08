import { NextResponse } from "next/server";
import { LOGIN_PATH } from "@/constants/auth";
import { sessionCookieOptions } from "@/lib/session";

/** Clears an unusable session cookie and returns the browser to the login page. */
export async function GET(request: Request) {
  const response = NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  response.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return response;
}

export async function POST() {
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return response;
}
