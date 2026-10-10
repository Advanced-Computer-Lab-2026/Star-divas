import { createHmac, timingSafeEqual } from "node:crypto";
import type { UserRole } from "@/constants/users";

// Signed session tokens. This module has no database imports so `src/proxy.ts`
// can verify a cookie without loading Mongoose.

export const SESSION_COOKIE_NAME = "guc_session";
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

export interface SessionPayload {
  userId: string;
  expiresAt: number;
  /** Used to reject sessions issued before a password reset or a sign-out. */
  issuedAt?: number;
  /** Routing hint only. Authorization always re-reads the user record. */
  role?: UserRole;
}

function encode(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function createSessionToken(
  userId: string,
  expiresAt: Date,
  secret = process.env.SESSION_SECRET,
  role?: UserRole,
  issuedAt = Date.now()
): string {
  if (!secret) throw new Error("SESSION_SECRET is required");
  const payload = encode(
    JSON.stringify({
      userId,
      expiresAt: expiresAt.getTime(),
      issuedAt,
      role,
    } satisfies SessionPayload)
  );
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(
  token: string,
  secret = process.env.SESSION_SECRET
): SessionPayload | null {
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expected = sign(payload, secret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(decode(payload)) as SessionPayload;
    if (typeof parsed.userId !== "string" || !parsed.userId.trim()
      || typeof parsed.expiresAt !== "number" || !Number.isFinite(parsed.expiresAt)
      || parsed.expiresAt <= Date.now()
      || (parsed.issuedAt !== undefined && (typeof parsed.issuedAt !== "number" || !Number.isFinite(parsed.issuedAt)))) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Session check timestamps are compared in milliseconds, and a token issued in
 * the same millisecond as a sign-out is rejected, so a new session must be
 * stamped strictly after the last revocation.
 */
export function nextSessionIssuedAt(
  sessionsRevokedAt: Date | null | undefined,
  now = Date.now()
): number {
  const revokedAt = sessionsRevokedAt?.getTime();
  return revokedAt !== undefined && Number.isFinite(revokedAt) && now <= revokedAt
    ? revokedAt + 1
    : now;
}

/** True when the token predates a password reset or a sign-out on the account. */
export function isSessionRevoked(
  issuedAt: number | undefined,
  account: { passwordChangedAt?: Date | null; sessionsRevokedAt?: Date | null }
): boolean {
  const issued = issuedAt ?? 0;
  if (account.passwordChangedAt && issued < account.passwordChangedAt.getTime()) {
    return true;
  }
  return Boolean(
    account.sessionsRevokedAt && issued <= account.sessionsRevokedAt.getTime()
  );
}

export function sessionCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
