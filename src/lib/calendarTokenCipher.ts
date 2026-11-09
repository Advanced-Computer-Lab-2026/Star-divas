import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { CalendarTokenCipher } from "@/types/calendar.types";

/**
 * Encrypts OAuth refresh tokens at rest with AES-256-GCM. The key is derived
 * from SESSION_SECRET, so no extra secret is needed; rotating SESSION_SECRET
 * makes stored tokens unreadable and students simply connect again.
 */
export function createCalendarTokenCipher(getSecret = () => process.env.SESSION_SECRET): CalendarTokenCipher {
  const key = () => {
    const secret = getSecret();
    if (!secret) throw new Error("SESSION_SECRET is required to protect calendar tokens.");
    return Buffer.from(hkdfSync("sha256", secret, "guc-advising", "calendar-refresh-token-v1", 32));
  };

  return {
    encrypt(plainText) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key(), iv);
      const data = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
      return ["v1", iv, cipher.getAuthTag(), data].map((part) => (
        typeof part === "string" ? part : part.toString("base64url")
      )).join(".");
    },
    decrypt(cipherText) {
      const [version, iv, tag, data] = cipherText.split(".");
      if (version !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised calendar token format.");
      const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
    },
  };
}
