import { userRepository } from "@/repositories/user.repository";
import type { IUserDocument } from "@/models/User";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  isSessionRevoked,
  verifySessionToken,
} from "@/lib/session";

export { SESSION_COOKIE_NAME, createSessionToken };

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

/**
 * Resolves the signed-in user from the session cookie only.
 */
export async function getAuthenticatedActor(
  request: Request,
): Promise<IUserDocument | null> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  return token ? getActorFromSessionToken(token) : null;
}

export async function getActorFromSessionToken(
  token: string
): Promise<IUserDocument | null> {
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const actor = await userRepository.findById(payload.userId);
  if (!actor || actor.accountStatus !== "active") return null;
  // A password reset or a sign-out ends every session issued before it.
  if (isSessionRevoked(payload.issuedAt, actor)) return null;
  return actor;
}

/**
 * Signs the cookie's account out on every device. Missing, forged, expired and
 * already-revoked cookies have nothing to revoke and resolve without a write.
 */
export async function revokeSessionsFromRequest(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (!token) return;
  const actor = await getActorFromSessionToken(token);
  if (!actor) return;
  await userRepository.revokeSessions(actor._id, new Date());
}
