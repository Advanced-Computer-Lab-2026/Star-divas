import { userRepository } from "@/repositories/user.repository";
import type { IUserDocument } from "@/models/User";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  verifySessionToken,
} from "@/lib/session";

export { SESSION_COOKIE_NAME, createSessionToken };
const DEMO_HEADER = "x-demo-user-email";

function readCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const item of cookieHeader.split(";")) {
    const [key, ...parts] = item.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(parts.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function getAuthenticatedActor(
  request: Request,
  options: { allowDemo?: boolean } = {},
): Promise<IUserDocument | null> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (token) {
    const actor = await getActorFromSessionToken(token);
    if (actor) return actor;
  }

  const demoEmail = request.headers.get(DEMO_HEADER);
  const demoAuthAllowed = options.allowDemo !== false && process.env.NODE_ENV !== "production";
  if (demoAuthAllowed && demoEmail) {
    return userRepository.findByEmail(demoEmail);
  }

  return null;
}

export async function getActorFromSessionToken(
  token: string
): Promise<IUserDocument | null> {
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const actor = await userRepository.findById(payload.userId);
  if (!actor || actor.accountStatus !== "active") return null;
  // A password reset signs out every session issued before it.
  if (
    actor.passwordChangedAt &&
    (payload.issuedAt ?? 0) < actor.passwordChangedAt.getTime()
  ) {
    return null;
  }
  return actor;
}
