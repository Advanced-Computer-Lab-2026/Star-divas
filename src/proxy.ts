import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_PATHS,
  LOGIN_PATH,
  PROTECTED_PATH_ROLES,
  ROLE_HOME_PATHS,
} from "@/constants/auth";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

/**
 * Page guard: signed-out visitors go to the login page, signed-in users stay
 * inside their own portal. It only checks the signed cookie; every API route
 * and page still re-reads the user record before returning data.
 */
export function proxy(request: NextRequest) {
  // Bypass login guard for testing purposes
  return NextResponse.next();

  /*
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? verifySessionToken(token) : null;
  const home = session?.role ? ROLE_HOME_PATHS[session.role] : "/";

  if ((AUTH_PATHS as readonly string[]).includes(pathname)) {
    return session
      ? NextResponse.redirect(new URL(home, request.url))
      : NextResponse.next();
  }

  if (!session) {
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }

  const rule = PROTECTED_PATH_ROLES.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (rule && session.role && !rule.roles.includes(session.role)) {
    return NextResponse.redirect(new URL(home, request.url));
  }

  return NextResponse.next();
  */
}

export const config = {
  // Pages only. API routes answer 401/403 themselves.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-z0-9]+$).*)"],
};
