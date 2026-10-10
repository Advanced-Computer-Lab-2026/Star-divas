import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import {
  FORMAT_PATTERNS,
  RESET_OTP_LENGTH,
  RESET_OTP_MAX_ATTEMPTS,
  RESET_OTP_RESEND_COOLDOWN_SECONDS,
  RESET_OTP_TTL_MINUTES,
  ROLE_HOME_PATHS,
} from "@/constants";
import type { IUserDocument } from "@/models/User";
import { nextSessionIssuedAt } from "@/lib/session";
import type { LoginResult, SessionUser } from "@/types/auth.types";
import type {
  LoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
} from "@/validators/auth.validator";

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const INVALID_CREDENTIALS =
  "That email and password don't match. Check them and try again.";
const INVALID_OTP =
  "That code is wrong or has expired. Check it or request a new one.";
const EMAIL_NOT_SENT =
  "We couldn't send the code to your email right now. Please try again in a few minutes.";
const BCRYPT_ROUNDS = 10;
// Compared against when no account matches, so response time does not reveal
// which emails exist.
const DUMMY_HASH = bcrypt.hashSync("no-such-account", BCRYPT_ROUNDS);

type AuthUser = Pick<
  IUserDocument,
  | "fullName"
  | "email"
  | "passwordHash"
  | "role"
  | "accountStatus"
  | "resetOtp"
  | "studentId"
  | "sessionsRevokedAt"
> & { _id: { toString(): string } };

export interface AuthUserStore {
  findByEmail(email: string): Promise<AuthUser | null>;
  setResetOtp(
    id: string,
    resetOtp: { codeHash: string; expiresAt: Date; requestedAt: Date }
  ): Promise<void>;
  incrementResetOtpAttempts(id: string): Promise<void>;
  clearResetOtp(id: string): Promise<void>;
  updatePassword(id: string, passwordHash: string, changedAt: Date): Promise<void>;
}

export interface AuthServiceOptions {
  users: AuthUserStore;
  sendOtpEmail: (input: {
    recipientEmail: string;
    recipientName: string;
    otp: string;
  }) => Promise<void>;
  /** Turns a send failure into a log line; defaults to the raw error message. */
  describeSendError?: (error: unknown) => string;
  now?: () => Date;
  generateOtp?: () => string;
  otpSecret?: () => string | undefined;
}

export function toSessionUser(user: AuthUser): SessionUser {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    studentId: user.studentId ?? null,
    homePath: ROLE_HOME_PATHS[user.role],
  };
}

/** Student roles use the student domain; staff roles use the staff domain. */
function emailMatchesRole(user: AuthUser): boolean {
  const isStudent =
    user.role === "normalStudent" || user.role === "advisingStudent";
  return (
    isStudent ? FORMAT_PATTERNS.STUDENT_EMAIL : FORMAT_PATTERNS.STAFF_EMAIL
  ).test(user.email);
}

export class AuthService {
  private readonly users: AuthUserStore;
  private readonly sendOtpEmail: AuthServiceOptions["sendOtpEmail"];
  private readonly describeSendError: (error: unknown) => string;
  private readonly now: () => Date;
  private readonly generateOtp: () => string;
  private readonly otpSecret: () => string | undefined;

  constructor(options: AuthServiceOptions) {
    this.users = options.users;
    this.sendOtpEmail = options.sendOtpEmail;
    this.describeSendError =
      options.describeSendError ??
      ((error) => (error instanceof Error ? error.message : "Unknown error"));
    this.now = options.now ?? (() => new Date());
    this.generateOtp =
      options.generateOtp ??
      (() =>
        randomInt(0, 10 ** RESET_OTP_LENGTH)
          .toString()
          .padStart(RESET_OTP_LENGTH, "0"));
    this.otpSecret = options.otpSecret ?? (() => process.env.SESSION_SECRET);
  }

  /** Requirement 1: GUC email + password, active accounts only. */
  async login(input: LoginInput): Promise<LoginResult> {
    const user = await this.users.findByEmail(input.email);
    const passwordMatches = await bcrypt
      .compare(input.password, user?.passwordHash ?? DUMMY_HASH)
      .catch(() => false);
    if (!user || !passwordMatches || !emailMatchesRole(user)) {
      throw new AuthError(INVALID_CREDENTIALS, 401);
    }
    if (user.accountStatus !== "active") {
      throw new AuthError(
        "This account is inactive. Contact the administration to reactivate it.",
        403
      );
    }
    return {
      user: toSessionUser(user),
      sessionIssuedAt: nextSessionIssuedAt(
        user.sessionsRevokedAt,
        this.now().getTime()
      ),
    };
  }

  /**
   * Requirement 2, step 1. Always resolves the same way so the response does
   * not reveal whether an account exists; only active accounts get a code.
   */
  async requestPasswordReset(input: PasswordResetRequestInput): Promise<void> {
    const user = await this.users.findByEmail(input.email);
    if (!user || user.accountStatus !== "active" || !emailMatchesRole(user)) {
      return;
    }

    const now = this.now();
    const lastRequestedAt = user.resetOtp?.requestedAt?.getTime();
    if (
      lastRequestedAt !== undefined &&
      now.getTime() - lastRequestedAt < RESET_OTP_RESEND_COOLDOWN_SECONDS * 1000
    ) {
      return;
    }

    const id = user._id.toString();
    const otp = this.generateOtp();
    await this.users.setResetOtp(id, {
      codeHash: this.hashOtp(id, otp),
      expiresAt: new Date(now.getTime() + RESET_OTP_TTL_MINUTES * 60 * 1000),
      requestedAt: now,
    });
    try {
      await this.sendOtpEmail({
        recipientEmail: user.email,
        recipientName: user.fullName,
        otp,
      });
    } catch (error) {
      await this.users.clearResetOtp(id);
      console.error("Password-reset email failed:", this.describeSendError(error), error);
      throw new AuthError(EMAIL_NOT_SENT, 503);
    }
  }

  /** Requirement 2, step 2: verify the single-use code and store the new password. */
  async confirmPasswordReset(input: PasswordResetConfirmInput): Promise<void> {
    const user = await this.users.findByEmail(input.email);
    const resetOtp = user?.resetOtp;
    if (!user || !resetOtp || user.accountStatus !== "active") {
      throw new AuthError(INVALID_OTP, 400);
    }

    const id = user._id.toString();
    if (
      resetOtp.expiresAt.getTime() <= this.now().getTime() ||
      resetOtp.attempts >= RESET_OTP_MAX_ATTEMPTS
    ) {
      await this.users.clearResetOtp(id);
      throw new AuthError(INVALID_OTP, 400);
    }

    const expected = Buffer.from(resetOtp.codeHash);
    const actual = Buffer.from(this.hashOtp(id, input.otp));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await this.users.incrementResetOtpAttempts(id);
      throw new AuthError(INVALID_OTP, 400);
    }

    await this.users.updatePassword(
      id,
      await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS),
      this.now()
    );
  }

  private hashOtp(userId: string, otp: string): string {
    const secret = this.otpSecret();
    if (!secret) throw new Error("SESSION_SECRET is required");
    return createHmac("sha256", secret).update(`${userId}:${otp}`).digest("hex");
  }
}
