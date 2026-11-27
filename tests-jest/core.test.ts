import { describe, expect, test } from "@jest/globals";
import { createSessionToken, verifySessionToken } from "@/lib/session";
import { formatWalletAmount, normalizeWalletAmount } from "@/utils/wallet.utils";
import { loginSchema, newPasswordSchema } from "@/validators/auth.validator";

describe("GUC Advising — Core Jest Suite", () => {
  test("1. loginSchema accepts GUC student/staff emails and rejects external domains", () => {
    expect(
      loginSchema.safeParse({
        email: "student@student.guc.edu.eg",
        password: "Password1",
      }).success
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        email: "advisor@guc.edu.eg",
        password: "Password1",
      }).success
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        email: "user@gmail.com",
        password: "Password1",
      }).success
    ).toBe(false);
  });

  test("2. newPasswordSchema enforces minimum length, letter, and number rules", () => {
    expect(newPasswordSchema.safeParse("Password1").success).toBe(true);
    expect(newPasswordSchema.safeParse("short1").success).toBe(false);
    expect(newPasswordSchema.safeParse("NoDigitsHere").success).toBe(false);
    expect(newPasswordSchema.safeParse("12345678").success).toBe(false);
  });

  test("3. normalizeWalletAmount accepts valid two-decimal EGP amounts and rejects invalid values", () => {
    expect(normalizeWalletAmount(1800)).toBe(1800);
    expect(normalizeWalletAmount(125.5)).toBe(125.5);
    expect(normalizeWalletAmount(-50)).toBeNull();
    expect(normalizeWalletAmount(10.125)).toBeNull();
    expect(normalizeWalletAmount(Number.NaN)).toBeNull();
  });

  test("4. formatWalletAmount formats amounts in EGP with two decimal places", () => {
    expect(formatWalletAmount(1800)).toBe("EGP\u00a01,800.00");
    expect(formatWalletAmount(0)).toBe("EGP\u00a00.00");
  });

  test("5. session tokens sign, verify, and reject tampered payloads", () => {
    const secret = "jest-test-session-secret";
    const expiresAt = new Date(Date.now() + 60_000);
    const token = createSessionToken("user-123", expiresAt, secret, "advisor", 1000);

    const verified = verifySessionToken(token, secret);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe("user-123");
    expect(verified?.role).toBe("advisor");

    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifySessionToken(tampered, secret)).toBeNull();
  });
});
