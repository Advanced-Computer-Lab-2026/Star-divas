import assert from "node:assert/strict";
import test from "node:test";
import nodemailer from "nodemailer";
import { NextRequest } from "next/server";
import { GET as logoutGet, POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as currentUser } from "@/app/api/auth/me/route";
import { ROLE_HOME_PATHS, USER_ROLES, type UserRole } from "@/constants";
import { describeMailError, sendPasswordResetOtpEmail } from "@/lib/mailer";
import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/session";
import { proxy } from "@/proxy";
import { userRepository } from "@/repositories/user.repository";
import { AuthError, AuthService } from "@/services/auth.service";

process.env.SESSION_SECRET = "guard-test-secret";
const ORIGIN = "http://localhost:3000";

function visit(path: string, role?: UserRole) {
  const headers = new Headers();
  if (role) {
    const token = createSessionToken("user-1", new Date(Date.now() + 60_000), undefined, role);
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);
  }
  return proxy(new NextRequest(`${ORIGIN}${path}`, { headers }));
}

const redirectTarget = (response: Response) => {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
};

const clearsSession = (response: Response) => {
  const cookie = response.headers.get("set-cookie") ?? "";
  return cookie.startsWith(`${SESSION_COOKIE_NAME}=;`) && /Max-Age=0/i.test(cookie);
};

for (const role of USER_ROLES) {
  const home = ROLE_HOME_PATHS[role];

  test(`${role}: signed in opens its home, signed out is sent to the login page`, () => {
    const signedIn = visit(home, role);
    assert.equal(redirectTarget(signedIn), null);
    assert.equal(redirectTarget(visit("/login", role)), home);

    // Signing out removes the cookie; the same page then needs a new login.
    assert.equal(redirectTarget(visit(home)), "/login");
  });
}

test("each role is kept out of the other portals", () => {
  assert.equal(redirectTarget(visit("/admin/course-offerings", "advisor")), "/advisor/students");
  assert.equal(redirectTarget(visit("/student/schedule", "coordinator")), "/coordinator/students");
  assert.equal(redirectTarget(visit("/advisor/students", "normalStudent")), "/student/schedule");
  assert.equal(redirectTarget(visit("/coordinator/students", "advisingStudent")), "/student/schedule");
  assert.equal(redirectTarget(visit("/coordinator/students", "administrator")), "/admin/students");
  assert.equal(redirectTarget(visit("/coordinator/advisors", "administrator")), "/admin/students");
  assert.equal(redirectTarget(visit("/admin/students/64-12345", "administrator")), null);
  assert.equal(redirectTarget(visit("/admin/students", "coordinator")), "/coordinator/students");
  assert.equal(redirectTarget(visit("/students/64-12345/schedule", "normalStudent")), "/student/schedule");
});

test("Sprint 3 office-hours and chat pages are restricted to their portal roles", () => {
  const chat = "/advising/students/64-12345/chat";
  assert.equal(redirectTarget(visit("/student/advising", "advisingStudent")), null);
  assert.equal(redirectTarget(visit("/student/advising", "normalStudent")), "/student/schedule");
  assert.equal(redirectTarget(visit("/advisor/office-hours", "advisor")), null);
  assert.equal(redirectTarget(visit("/advisor/office-hours", "coordinator")), "/coordinator/students");
  assert.equal(redirectTarget(visit(chat, "advisor")), null);
  assert.equal(redirectTarget(visit(chat, "coordinator")), null);
  assert.equal(redirectTarget(visit(chat, "administrator")), "/admin/students");
});

test("a tampered or missing session never reaches a page", () => {
  const forged = new Headers({ cookie: `${SESSION_COOKIE_NAME}=not-a-real-token` });
  const response = proxy(new NextRequest(`${ORIGIN}/admin/course-offerings`, { headers: forged }));
  assert.equal(redirectTarget(response), "/login");
  assert.equal(redirectTarget(visit("/")), "/login");
  assert.equal(redirectTarget(visit("/login")), null);
  assert.equal(redirectTarget(visit("/forgot-password")), null);
});

test("logout clears the session cookie for POST and GET", async () => {
  const posted = await logoutPost(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }));
  assert.equal(posted.status, 200);
  assert.ok(clearsSession(posted));

  const visited = await logoutGet(new Request(`${ORIGIN}/api/auth/logout`));
  assert.equal(redirectTarget(visited), "/login");
  assert.ok(clearsSession(visited));
});

test("the reset email goes to the account address and carries the code", async () => {
  const transport = nodemailer.createTransport({ jsonTransport: true });
  let sent = "";
  const original = transport.sendMail.bind(transport);
  transport.sendMail = (async (mail: Parameters<typeof original>[0]) => {
    const info = await original(mail);
    sent = String((info as { message: string }).message);
    return info;
  }) as typeof transport.sendMail;

  await sendPasswordResetOtpEmail(
    { recipientEmail: "noha.adel@guc.edu.eg", recipientName: "Noha Adel", otp: "482913" },
    transport
  );
  const message = JSON.parse(sent);
  assert.equal(message.to[0].address, "noha.adel@guc.edu.eg");
  assert.match(message.subject, /password reset code/);
  assert.match(message.text, /482913/);
  assert.match(message.text, /Noha Adel/);
});

test("a failed email send is reported, logged with its cause, and leaves no code behind", async () => {
  const user = {
    _id: { toString: () => "user-1" },
    fullName: "Noha Adel",
    email: "noha.adel@guc.edu.eg",
    passwordHash: "x",
    role: "advisor" as const,
    accountStatus: "active" as const,
    resetOtp: null as null | { codeHash: string; expiresAt: Date; requestedAt: Date; attempts: number },
    studentId: undefined,
  };
  const service = new AuthService({
    users: {
      findByEmail: async () => user,
      setResetOtp: async (_id, otp) => {
        user.resetOtp = { ...otp, attempts: 0 };
      },
      incrementResetOtpAttempts: async () => {},
      clearResetOtp: async () => {
        user.resetOtp = null;
      },
      updatePassword: async () => {},
    },
    sendOtpEmail: async () => {
      throw Object.assign(new Error("Invalid login"), { code: "EAUTH" });
    },
    describeSendError: describeMailError,
    otpSecret: () => "test-secret",
  });

  const logged: unknown[][] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    await assert.rejects(
      service.requestPasswordReset({ email: user.email }),
      (error: unknown) => error instanceof AuthError && error.status === 503
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(user.resetOtp, null);
  assert.match(String(logged[0]?.[1]), /app password/);
});

test("the session check accepts a live account and rejects every other case", async () => {
  const account = {
    _id: { toString: () => "user-1" },
    fullName: "Omar Adel",
    email: "omar.adel@guc.edu.eg",
    role: "coordinator",
    accountStatus: "active",
    passwordChangedAt: null as Date | null,
  };
  const original = userRepository.findById;
  userRepository.findById = (async (id: string) =>
    id === "user-1" ? account : null) as unknown as typeof userRepository.findById;
  const check = (userId?: string) => {
    const headers = new Headers();
    if (userId) {
      const token = createSessionToken(userId, new Date(Date.now() + 60_000), undefined, "coordinator");
      headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);
    }
    return currentUser(new Request(`${ORIGIN}/api/auth/me`, { headers }));
  };

  try {
    const live = await check("user-1");
    assert.equal(live.status, 200);
    const body = await live.json();
    assert.equal(body.user.homePath, "/coordinator/students");
    assert.equal("passwordHash" in body.user, false);

    assert.equal((await check()).status, 401);
    assert.equal((await check("someone-else")).status, 401);

    account.passwordChangedAt = new Date(Date.now() + 60_000);
    assert.equal((await check("user-1")).status, 401);
    account.passwordChangedAt = null;
    account.accountStatus = "inactive";
    assert.equal((await check("user-1")).status, 401);
  } finally {
    userRepository.findById = original;
  }
});
