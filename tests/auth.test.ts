import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { getActorFromSessionToken } from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  nextSessionIssuedAt,
  verifySessionToken,
} from "@/lib/session";
import { userRepository } from "@/repositories/user.repository";
import {
  AuthError,
  AuthService,
  type AuthUserStore,
} from "@/services/auth.service";
import {
  loginSchema,
  passwordResetConfirmSchema,
} from "@/validators/auth.validator";

type StoredUser = NonNullable<Awaited<ReturnType<AuthUserStore["findByEmail"]>>> & {
  passwordChangedAt?: Date;
};

const PASSWORD = "Correct-horse-1";

function createHarness(overrides: Partial<StoredUser> = {}) {
  const user = {
    _id: { toString: () => "user-1" },
    fullName: "Mariam Hassan",
    email: "mariam.hassan@student.guc.edu.eg",
    passwordHash: bcrypt.hashSync(PASSWORD, 4),
    role: "advisingStudent",
    accountStatus: "active",
    resetOtp: null,
    studentId: "64-12345",
    ...overrides,
  } as StoredUser;
  const sent: string[] = [];
  let now = new Date("2026-10-08T10:00:00.000Z");
  const users: AuthUserStore = {
    findByEmail: async (email) => (email === user.email ? user : null),
    setResetOtp: async (_id, otp) => {
      user.resetOtp = { ...otp, attempts: 0 };
    },
    incrementResetOtpAttempts: async () => {
      if (user.resetOtp) user.resetOtp.attempts += 1;
    },
    clearResetOtp: async () => {
      user.resetOtp = null;
    },
    updatePassword: async (_id, passwordHash, changedAt) => {
      user.passwordHash = passwordHash;
      user.passwordChangedAt = changedAt;
      user.resetOtp = null;
    },
  };
  const service = new AuthService({
    users,
    sendOtpEmail: async ({ otp }) => {
      sent.push(otp);
    },
    now: () => now,
    otpSecret: () => "test-secret",
  });
  return {
    user,
    sent,
    service,
    advance: (seconds: number) => {
      now = new Date(now.getTime() + seconds * 1000);
    },
  };
}

const rejectsWith = (status: number) => (error: unknown) =>
  error instanceof AuthError && error.status === status;

test("login returns the session user and role home for valid credentials", async () => {
  const { service, user } = createHarness();
  const result = await service.login({ email: user.email, password: PASSWORD });
  assert.equal(result.user.role, "advisingStudent");
  assert.equal(result.user.homePath, "/student/academic-history");
  assert.equal("passwordHash" in result.user, false);
  assert.equal("sessionsRevokedAt" in result.user, false);
});

test("login rejects a wrong password and an unknown email identically", async () => {
  const { service, user } = createHarness();
  const wrong = await service
    .login({ email: user.email, password: "Wrong-pass-1" })
    .catch((error: AuthError) => error);
  const unknown = await service
    .login({ email: "nobody@guc.edu.eg", password: PASSWORD })
    .catch((error: AuthError) => error);
  assert.ok(wrong instanceof AuthError && unknown instanceof AuthError);
  assert.equal(wrong.status, 401);
  assert.equal(wrong.message, unknown.message);
});

test("login refuses inactive accounts and placeholder hashes", async () => {
  const inactive = createHarness({ accountStatus: "inactive" });
  await assert.rejects(
    inactive.service.login({ email: inactive.user.email, password: PASSWORD }),
    rejectsWith(403)
  );
  const placeholder = createHarness({ passwordHash: "$demo$placeholder" });
  await assert.rejects(
    placeholder.service.login({ email: placeholder.user.email, password: PASSWORD }),
    rejectsWith(401)
  );
});

test("login refuses a staff role on a student email domain", async () => {
  const { service, user } = createHarness({ role: "advisor" });
  await assert.rejects(
    service.login({ email: user.email, password: PASSWORD }),
    rejectsWith(401)
  );
});

test("validators accept only GUC emails and strong new passwords", () => {
  assert.equal(loginSchema.safeParse({ email: "a@gmail.com", password: "x" }).success, false);
  const parsed = loginSchema.parse({ email: " Noha.Adel@GUC.edu.eg ", password: "x" });
  assert.equal(parsed.email, "noha.adel@guc.edu.eg");
  const base = { email: "noha.adel@guc.edu.eg", otp: "123456" };
  assert.equal(passwordResetConfirmSchema.safeParse({ ...base, newPassword: "short1" }).success, false);
  assert.equal(passwordResetConfirmSchema.safeParse({ ...base, newPassword: "lettersonly" }).success, false);
  assert.equal(passwordResetConfirmSchema.safeParse({ ...base, otp: "12345", newPassword: PASSWORD }).success, false);
  assert.equal(passwordResetConfirmSchema.safeParse({ ...base, newPassword: PASSWORD }).success, true);
});

test("password reset emails a hashed, single-use code and changes the password", async () => {
  const { service, user, sent } = createHarness();
  await service.requestPasswordReset({ email: user.email });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /^\d{6}$/);
  assert.notEqual(user.resetOtp?.codeHash, sent[0]);

  await service.confirmPasswordReset({ email: user.email, otp: sent[0], newPassword: "Brand-new-2" });
  assert.equal(user.resetOtp, null);
  assert.ok(user.passwordChangedAt);
  await service.login({ email: user.email, password: "Brand-new-2" });
  await assert.rejects(service.login({ email: user.email, password: PASSWORD }), rejectsWith(401));
  await assert.rejects(
    service.confirmPasswordReset({ email: user.email, otp: sent[0], newPassword: "Another-one-3" }),
    rejectsWith(400)
  );
});

test("password reset sends nothing for unknown or inactive accounts", async () => {
  const unknown = createHarness();
  await unknown.service.requestPasswordReset({ email: "nobody@guc.edu.eg" });
  assert.equal(unknown.sent.length, 0);
  const inactive = createHarness({ accountStatus: "inactive" });
  await inactive.service.requestPasswordReset({ email: inactive.user.email });
  assert.equal(inactive.sent.length, 0);
});

test("password reset enforces the resend cooldown and the expiry", async () => {
  const { service, user, sent, advance } = createHarness();
  await service.requestPasswordReset({ email: user.email });
  advance(30);
  await service.requestPasswordReset({ email: user.email });
  assert.equal(sent.length, 1);
  advance(31);
  await service.requestPasswordReset({ email: user.email });
  assert.equal(sent.length, 2);

  advance(10 * 60 + 1);
  await assert.rejects(
    service.confirmPasswordReset({ email: user.email, otp: sent[1], newPassword: "Brand-new-2" }),
    rejectsWith(400)
  );
  assert.equal(user.resetOtp, null);
});

test("password reset locks the code after five wrong attempts", async () => {
  const { service, user, sent } = createHarness();
  await service.requestPasswordReset({ email: user.email });
  const wrong = sent[0] === "000000" ? "111111" : "000000";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await assert.rejects(
      service.confirmPasswordReset({ email: user.email, otp: wrong, newPassword: "Brand-new-2" }),
      rejectsWith(400)
    );
  }
  await assert.rejects(
    service.confirmPasswordReset({ email: user.email, otp: sent[0], newPassword: "Brand-new-2" }),
    rejectsWith(400)
  );
  await service.login({ email: user.email, password: PASSWORD });
});

test("session tokens carry the role and reject tampering and expiry", () => {
  const token = createSessionToken("user-1", new Date(Date.now() + 60_000), "secret", "advisor");
  const payload = verifySessionToken(token, "secret");
  assert.equal(payload?.userId, "user-1");
  assert.equal(payload?.role, "advisor");
  assert.equal(typeof payload?.issuedAt, "number");
  assert.equal(verifySessionToken(token, "other-secret"), null);
  assert.equal(verifySessionToken(`${token}x`, "secret"), null);
  const expired = createSessionToken("user-1", new Date(Date.now() - 1), "secret");
  assert.equal(verifySessionToken(expired, "secret"), null);
});

const SIGN_OUT_SECRET = "sign-out-test-secret";
const ORIGIN = "http://localhost:3000";

function withAccountStore(account: {
  _id: { toString(): string };
  accountStatus: string;
  passwordChangedAt: Date | null;
  sessionsRevokedAt: Date | null;
}) {
  const originalSecret = process.env.SESSION_SECRET;
  const originalFindById = userRepository.findById;
  const originalRevoke = userRepository.revokeSessions;
  const revocations: Date[] = [];
  process.env.SESSION_SECRET = SIGN_OUT_SECRET;
  userRepository.findById = (async (id: string) =>
    id === account._id.toString() ? account : null) as unknown as typeof userRepository.findById;
  userRepository.revokeSessions = async (_id, revokedAt) => {
    revocations.push(revokedAt);
    account.sessionsRevokedAt = revokedAt;
  };
  return {
    revocations,
    restore() {
      process.env.SESSION_SECRET = originalSecret;
      userRepository.findById = originalFindById;
      userRepository.revokeSessions = originalRevoke;
    },
  };
}

const tokenFor = (issuedAt = Date.now()) =>
  createSessionToken("user-1", new Date(Date.now() + 60_000), SIGN_OUT_SECRET, "advisor", issuedAt);

const logoutWith = (token?: string) =>
  logoutPost(
    new Request(`${ORIGIN}/api/auth/logout`, {
      method: "POST",
      headers: token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {},
    })
  );

const clearsSession = (response: Response) => {
  const cookie = response.headers.get("set-cookie") ?? "";
  return cookie.startsWith(`${SESSION_COOKIE_NAME}=;`) && /Max-Age=0/i.test(cookie);
};

test("signing out revokes the session on the server, so a copied cookie stops working", async () => {
  const account = {
    _id: { toString: () => "user-1" },
    accountStatus: "active",
    passwordChangedAt: null,
    sessionsRevokedAt: null as Date | null,
  };
  const store = withAccountStore(account);
  try {
    const copied = tokenFor(Date.now() - 1);
    const otherDevice = tokenFor(Date.now() - 1);
    assert.ok(await getActorFromSessionToken(copied));

    const response = await logoutWith(copied);
    assert.equal(response.status, 200);
    assert.ok(clearsSession(response));
    assert.equal(store.revocations.length, 1);

    assert.equal(await getActorFromSessionToken(copied), null);
    assert.equal(await getActorFromSessionToken(otherDevice), null);
    // A token stamped in the same millisecond as the sign-out is also rejected.
    assert.equal(await getActorFromSessionToken(tokenFor(account.sessionsRevokedAt!.getTime())), null);

    // Signing out again with the dead cookie does not write a new revocation.
    const again = await logoutWith(copied);
    assert.equal(again.status, 200);
    assert.ok(clearsSession(again));
    assert.equal(store.revocations.length, 1);
  } finally {
    store.restore();
  }
});

test("a new login after signing out issues a session that is accepted", async () => {
  const revokedAt = new Date("2026-10-08T10:00:00.000Z");
  const { service, user } = createHarness({ sessionsRevokedAt: revokedAt });
  const sameMillisecond = await service.login({ email: user.email, password: PASSWORD });
  assert.ok(sameMillisecond.sessionIssuedAt > revokedAt.getTime());

  assert.equal(nextSessionIssuedAt(revokedAt, revokedAt.getTime() - 5), revokedAt.getTime() + 1);
  assert.equal(nextSessionIssuedAt(revokedAt, revokedAt.getTime() + 5), revokedAt.getTime() + 5);
  assert.equal(nextSessionIssuedAt(null, 42), 42);

  const account = {
    _id: { toString: () => "user-1" },
    accountStatus: "active",
    passwordChangedAt: null,
    sessionsRevokedAt: new Date() as Date | null,
  };
  const store = withAccountStore(account);
  try {
    const fresh = tokenFor(nextSessionIssuedAt(account.sessionsRevokedAt));
    assert.ok(await getActorFromSessionToken(fresh));
  } finally {
    store.restore();
  }
});

test("signing out without a cookie, or with a forged one, still clears it", async () => {
  const account = {
    _id: { toString: () => "user-1" },
    accountStatus: "active",
    passwordChangedAt: null,
    sessionsRevokedAt: null as Date | null,
  };
  const store = withAccountStore(account);
  try {
    for (const response of [await logoutWith(), await logoutWith("not-a-real-token")]) {
      assert.equal(response.status, 200);
      assert.ok(clearsSession(response));
    }
    assert.equal(store.revocations.length, 0);
    assert.equal(account.sessionsRevokedAt, null);
  } finally {
    store.restore();
  }
});
