import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { userRepository } from "@/repositories/user.repository";
import type { IUserDocument } from "@/models/User";

export const SESSION_COOKIE_NAME = "guc_session";
const DEMO_HEADER = "x-demo-user-email";

interface SessionPayload {
  userId: string;
  expiresAt: number;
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
  secret = process.env.SESSION_SECRET
): string {
  if (!secret) throw new Error("SESSION_SECRET is required");
  const payload = encode(
    JSON.stringify({ userId, expiresAt: expiresAt.getTime() } satisfies SessionPayload)
  );
  return `${payload}.${sign(payload, secret)}`;
}

function verifySessionToken(
  token: string,
  secret = process.env.SESSION_SECRET
): SessionPayload | null {
  if (!secret) return null;
  const [payload, signature] = token.split(".");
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
    if (!parsed.userId || parsed.expiresAt <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const item of cookieHeader.split(";")) {
    const [key, ...parts] = item.trim().split("=");
    if (key === name) return decodeURIComponent(parts.join("="));
  }
  return null;
}

export async function getAuthenticatedActor(
  request: Request
): Promise<IUserDocument | null> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (token) {
    const actor = await getActorFromSessionToken(token);
    if (actor) return actor;
  }

  const demoEmail = request.headers.get(DEMO_HEADER);
  const demoAuthAllowed = process.env.NODE_ENV !== "production";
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
  return userRepository.findById(payload.userId);
}
