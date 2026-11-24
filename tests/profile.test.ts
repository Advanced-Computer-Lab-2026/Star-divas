import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { USER_ROLES, ROLE_HOME_PATHS, type UserRole, type ScheduleStatus } from "@/constants";
import { getAuthenticatedActor } from "@/lib/auth";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { createProfileHandler } from "@/lib/profileApi";
import { createSessionToken, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";
import type { IUserDocument } from "@/models/User";
import { userRepository } from "@/repositories/user.repository";
import { ProfileService, ProfileAuthenticationError } from "@/services/profile.service";
import { proxy } from "@/proxy";
import ProfileDetails from "@/components/profile/profileDetails";
import type { ProfileActor, ProfileAdvisorRecord, ProfileReadRepository, ProfileUserRecord } from "@/types/profile.types";
import type { ScheduleTerm } from "@/types/schedule.types";
import { navigationForRole } from "@/utils/navigation.utils";

process.env.SESSION_SECRET = "profile-unit-test-secret";
const userId = "000000000000000000000001";
const actor: ProfileActor = { userId, accountStatus: "active" };
const term: ScheduleTerm = { id: "000000000000000000000101", season: "Winter", academicYear: "2026/2027" };
const now = new Date("2026-10-08T22:30:00Z");

function user(role: UserRole = "advisingStudent"): ProfileUserRecord {
  return { id: userId, role, fullName: "Profile Test Student", email: "profile.test@student.guc.edu.eg",
    accountStatus: "active", studentId: "64-00001", major: "CS", currentSemester: 7,
    academicStanding: "probation", assignedAdvisorId: "000000000000000000000003" };
}

class FakeRepository implements ProfileReadRepository {
  currentUser: ProfileUserRecord | null = user();
  advisor: ProfileAdvisorRecord | null = { fullName: "Test Advisor", email: "profile.advisor@guc.edu.eg", accountStatus: "active", inAdvisingSystem: true };
  scheduleStatus: ScheduleStatus | null = "draft";
  queries: unknown[] = [];
  async findUser(id: string) { this.queries.push(["user", id]); return this.currentUser; }
  async findAdvisor(id: string) { this.queries.push(["advisor", id]); return this.advisor; }
  async findScheduleStatus(id: string, termId: string) { this.queries.push(["schedule", id, termId]); return this.scheduleStatus; }
}

function fixture(role: UserRole = "advisingStudent", terms: ScheduleTerm[] = [term]) {
  const repository = new FakeRepository();
  repository.currentUser = user(role);
  let date = "";
  const service = new ProfileService(repository, { async findCurrentTerms(value) { date = value; return terms; } });
  return { repository, service, date: () => date };
}

for (const role of USER_ROLES) {
  test(`profile exposes only the applicable fields for ${role}`, async () => {
    const { service, repository } = fixture(role);
    Object.assign(repository.currentUser!, { passwordHash: "SECRET", resetOtp: { codeHash: "OTP" }, advisorHistory: ["PRIVATE"], walletBalance: 900, academicRecord: { current: ["HIDDEN"] } });
    const result = await service.getOwnProfile(actor, now);
    assert.equal(result.role, role);
    assert.equal(result.fullName, "Profile Test Student");
    assert.equal(result.email, repository.currentUser!.email);
    const isStudent = role === "normalStudent" || role === "advisingStudent";
    assert.equal(Boolean(result.student), isStudent);
    const json = JSON.stringify(result);
    for (const secret of ["SECRET", "OTP", "PRIVATE", "passwordHash", "resetOtp", "walletBalance", "academicRecord"]) assert.equal(json.includes(secret), false);
    if (!isStudent) assert.deepEqual(repository.queries, [["user", userId]]);
    if (role === "normalStudent") {
      assert.equal(result.student?.advisor, null);
      assert.equal(repository.queries.some(query => (query as string[])[0] === "advisor"), false);
    }
  });
}

test("profile works with incomplete academic data and never requires GPA/history", async () => {
  const { repository, service } = fixture();
  repository.currentUser = { id: userId, role: "advisingStudent", fullName: "Incomplete", email: "incomplete@student.guc.edu.eg", accountStatus: "active", assignedAdvisorId: null };
  const result = await service.getOwnProfile(actor, now);
  assert.equal(result.student?.studentId, null);
  assert.equal(result.student?.major, null);
  assert.equal(result.student?.currentSemester, null);
  assert.equal(result.student?.academicStanding, null);
  assert.equal(result.student?.schedule.state, "missingStudentId");
  assert.deepEqual(result.student?.advisor, { state: "unassigned" });
});

test("authentication is required before any profile query", async () => {
  const { repository, service } = fixture();
  await assert.rejects(service.getOwnProfile(null), ProfileAuthenticationError);
  await assert.rejects(service.getOwnProfile({ ...actor, accountStatus: "inactive" }), ProfileAuthenticationError);
  assert.equal(repository.queries.length, 0);
});

test("deleted, deactivated and mismatched database users are rejected", async () => {
  const { repository, service } = fixture();
  for (const value of [null, { ...user(), accountStatus: "inactive" as const }, { ...user(), id: "another-user" }]) {
    repository.currentUser = value;
    await assert.rejects(service.getOwnProfile(actor), ProfileAuthenticationError);
  }
});

test("advisor assignment reflects reassignment without writing student data", async () => {
  const { repository, service } = fixture();
  assert.deepEqual((await service.getOwnProfile(actor, now)).student?.advisor, { state: "assigned", fullName: "Test Advisor", email: "profile.advisor@guc.edu.eg" });
  repository.currentUser!.assignedAdvisorId = "000000000000000000000009";
  repository.advisor = { ...repository.advisor!, fullName: "New Advisor", email: "new@guc.edu.eg" };
  assert.equal((await service.getOwnProfile(actor, now)).student?.advisor?.state, "assigned");
  assert.ok(JSON.stringify((await service.getOwnProfile(actor, now)).student?.advisor).includes("New Advisor"));
  assert.ok(repository.queries.some(query => JSON.stringify(query) === JSON.stringify(["advisor", "000000000000000000000009"])));
});

test("unassigned, removed, inactive and missing advisors have explicit states", async () => {
  const { repository, service } = fixture();
  repository.currentUser!.assignedAdvisorId = null;
  assert.deepEqual((await service.getOwnProfile(actor, now)).student?.advisor, { state: "unassigned" });
  repository.currentUser!.assignedAdvisorId = "000000000000000000000009";
  repository.advisor!.inAdvisingSystem = false;
  assert.deepEqual((await service.getOwnProfile(actor, now)).student?.advisor, { state: "unavailable", reason: "removed", fullName: "Test Advisor", email: "profile.advisor@guc.edu.eg" });
  repository.advisor!.accountStatus = "inactive";
  assert.equal(((await service.getOwnProfile(actor, now)).student?.advisor as { reason: string }).reason, "inactive");
  repository.advisor = null;
  assert.deepEqual((await service.getOwnProfile(actor, now)).student?.advisor, { state: "unavailable", reason: "missing", fullName: null, email: null });
});

test("current-term status uses Cairo date and never reads timetable data or stale user workflow", async () => {
  const { repository, service, date } = fixture();
  Object.assign(repository.currentUser!, { workflowStatus: "processed" });
  const result = await service.getOwnProfile(actor, now);
  assert.equal(date(), "2026-10-09");
  assert.deepEqual(result.student?.schedule, { state: "available", term, status: "draft" });
  assert.ok(repository.queries.some(query => JSON.stringify(query) === JSON.stringify(["schedule", "64-00001", term.id])));
  assert.equal(JSON.stringify(result).includes("assignedSlots"), false);
});

test("no schedule is not reported as an assigned normal-student schedule", async () => {
  const { repository, service } = fixture("normalStudent");
  repository.scheduleStatus = null;
  assert.deepEqual((await service.getOwnProfile(actor, now)).student?.schedule, { state: "notAssigned", term });
});

test("missing and overlapping current terms do not fabricate a status", async () => {
  for (const [terms, state] of [[[], "noCurrentTerm"], [[term, { ...term, id: "other" }], "ambiguousTerm"]] as const) {
    const { service, repository } = fixture("advisingStudent", [...terms]);
    assert.equal((await service.getOwnProfile(actor, now)).student?.schedule.state, state);
    assert.equal(repository.queries.some(query => (query as string[])[0] === "schedule"), false);
  }
});

test("HTTP profile is self-only, rejects target selectors and forbids shared caching", async () => {
  const { service, repository } = fixture();
  const handler = createProfileHandler(async () => actor, service);
  const response = await handler(new Request("http://localhost/api/profile/me"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("vary"), "Cookie");
  assert.equal((await response.json()).data.fullName, repository.currentUser!.fullName);
  for (const query of ["userId=someone-else", "studentId=64-99999", "role=administrator", "term=another-term"]) {
    const denied = await handler(new Request(`http://localhost/api/profile/me?${query}`));
    assert.equal(denied.status, 400);
    assert.ok((await denied.json()).details);
  }
});

test("HTTP profile returns 401 for absent/deactivated users", async () => {
  const { service, repository } = fixture();
  const request = new Request("http://localhost/api/profile/me");
  assert.equal((await createProfileHandler(async () => null, service)(request)).status, 401);
  repository.currentUser!.accountStatus = "inactive";
  assert.equal((await createProfileHandler(async () => actor, service)(request)).status, 401);
});

test("database and unexpected errors are not returned as empty profiles or leaked", async t => {
  const { service } = fixture();
  t.mock.method(console, "error", () => {});
  for (const failure of [new DatabaseConfigurationError(), new DatabaseConnectionError("private-uri"), new Error("private-record")]) {
    const handler = createProfileHandler(async () => { throw failure; }, service);
    const response = await handler(new Request("http://localhost/api/profile/me"));
    assert.equal(response.status, failure instanceof DatabaseConfigurationError || failure instanceof DatabaseConnectionError ? 503 : 500);
    const body = await response.text();
    assert.equal(body.includes("private-"), false);
    assert.equal(body.includes('"data"'), false);
  }
});

test("session authentication ignores forged identity headers", async t => {
  t.mock.method(userRepository, "findByEmail", async () => { assert.fail("demo lookup must not run"); });
  for (const cookie of ["", "guc_session=forged", "guc_session=%broken"]) {
    const request = new Request("http://localhost/api/profile/me", { headers: { cookie, "x-demo-user-email": "admin@guc.edu.eg" } });
    assert.equal(await getAuthenticatedActor(request), null);
  }
});

test("signed sessions re-read active account state and reject password-reset sessions", async t => {
  let record = { ...user(), _id: userId } as unknown as IUserDocument;
  t.mock.method(userRepository, "findById", async () => record);
  const token = createSessionToken(userId, new Date(Date.now() + 60_000));
  const request = new Request("http://localhost/api/profile/me", { headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` } });
  assert.equal(await getAuthenticatedActor(request), record);
  record = { ...record, accountStatus: "inactive" } as IUserDocument;
  assert.equal(await getAuthenticatedActor(request), null);
  record = { ...record, accountStatus: "active", passwordChangedAt: new Date(Date.now() + 1000) } as IUserDocument;
  assert.equal(await getAuthenticatedActor(request), null);
  const expired = createSessionToken(userId, new Date(Date.now() - 1000));
  assert.equal(verifySessionToken(expired), null);
  assert.equal(verifySessionToken(token + ".extra"), null);
  assert.equal(verifySessionToken(token + "tamper"), null);
});

test("signed malformed payloads cannot omit expiry or use invalid expiry/issuance types", () => {
  for (const payload of [{ userId }, { userId, expiresAt: "future" }, { userId: 7, expiresAt: Date.now() + 1000 }, { userId, expiresAt: Date.now() + 1000, issuedAt: "yesterday" }]) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = createHmac("sha256", process.env.SESSION_SECRET!).update(encoded).digest("base64url");
    assert.equal(verifySessionToken(`${encoded}.${signature}`), null);
  }
});

for (const role of USER_ROLES) {
  test(`${role} can open its own profile and keeps its own navigation`, () => {
    const token = createSessionToken(userId, new Date(Date.now() + 60_000), undefined, role);
    const response = proxy(new NextRequest("http://localhost/profile", { headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` } }));
    assert.equal(response.headers.get("location"), null);
    const navigation = navigationForRole(role, "/profile");
    assert.equal(navigation.homeHref, ROLE_HOME_PATHS[role]);
    assert.ok(navigation.links.some(link => link.href === "/profile"));
    if (role === "normalStudent") assert.deepEqual(navigation.links.map(link => link.href), ["/student/schedule", "/profile", "/notifications"]);
  });
}

test("administrator navigation uses only the admin student directory", () => {
  const admin = navigationForRole("administrator", "/admin/students");
  assert.equal(admin.portalLabel, "Admin portal");
  assert.deepEqual(admin.links.filter(link => link.label === "Student directory").map(link => link.href), ["/admin/students"]);
  assert.equal(admin.links.some(link => link.href.startsWith("/coordinator")), false);
  for (const role of ["coordinator", "advisor"] as const) {
    assert.deepEqual(navigationForRole(role, "/advising/students/64-00001/schedule"), navigationForRole(role, "/profile"));
  }
});

test("coordinator navigation keeps daily work visible and groups the rest without losing routes", () => {
  const coordinator = navigationForRole("coordinator", "/coordinator/students");
  assert.deepEqual(coordinator.primaryLinks.map(link => link.href), [
    "/coordinator/students",
    "/coordinator/workflow",
  ]);
  assert.deepEqual(coordinator.groups.map(group => group.label), [
    "Requests",
    "Operations",
    "Records",
    "Account",
  ]);
  const groupedLinks = [
    ...coordinator.primaryLinks,
    ...coordinator.groups.flatMap(group => group.links),
  ];
  assert.deepEqual(groupedLinks, coordinator.links);
  assert.equal(new Set(groupedLinks.map(link => link.href)).size, coordinator.links.length);
});

test("all role navigations keep primary destinations visible and group secondary routes", () => {
  const expected: Record<UserRole, { primary: string[]; groups: string[]; links: string[] }> = {
    normalStudent: {
      primary: ["/student/schedule"],
      groups: ["Account"],
      links: ["/student/schedule", "/profile", "/notifications"],
    },
    advisingStudent: {
      primary: ["/student/schedule", "/student/academic-history"],
      groups: ["Requests", "Records", "Planning", "Account"],
      links: [
        "/student/schedule", "/student/academic-history", "/student/slot-changes",
        "/student/financial-reversals", "/student/exit-exams", "/student/transcript",
        "/student/wallet", "/student/preferences", "/student/graduation-plan",
        "/profile", "/notifications",
      ],
    },
    advisor: {
      primary: ["/advisor/students"],
      groups: ["Requests", "Planning", "Account"],
      links: [
        "/advisor/students", "/advising/slot-changes", "/advisor/financial-reversals",
        "/advisor/exit-exams", "/advisor/graduation-plans", "/profile", "/notifications",
      ],
    },
    coordinator: {
      primary: ["/coordinator/students", "/coordinator/workflow"],
      groups: ["Requests", "Operations", "Records", "Account"],
      links: [
        "/coordinator/students", "/coordinator/workflow", "/coordinator/mandatory-removals",
        "/advising/slot-changes", "/coordinator/extra-hours", "/coordinator/financial-reversals",
        "/coordinator/exit-exams", "/coordinator/advisors", "/coordinator/course-offerings",
        "/coordinator/schedule-templates", "/coordinator/financial-records",
        "/coordinator/activity", "/coordinator/graduation-plans", "/profile", "/notifications",
      ],
    },
    administrator: {
      primary: ["/admin/courses", "/admin/students"],
      groups: ["Operations", "Records", "Account"],
      links: [
        "/admin/courses", "/admin/students", "/admin/course-offerings", "/admin/terms",
        "/admin/financial-records", "/admin/activity", "/profile", "/notifications",
      ],
    },
  };

  for (const role of USER_ROLES) {
    const navigation = navigationForRole(role, "/profile");
    const groupedLinks = [
      ...navigation.primaryLinks,
      ...navigation.groups.flatMap(group => group.links),
    ];
    assert.deepEqual(navigation.primaryLinks.map(link => link.href), expected[role].primary);
    assert.deepEqual(navigation.groups.map(group => group.label), expected[role].groups);
    assert.deepEqual(navigation.links.map(link => link.href).sort(), [...expected[role].links].sort());
    assert.deepEqual(groupedLinks, navigation.links);
    assert.equal(new Set(navigation.links.map(link => link.href)).size, navigation.links.length);
  }
});

test("profile presentation distinguishes unavailable values, draft status and staff details", async () => {
  const { repository, service } = fixture();
  repository.currentUser!.major = undefined;
  const student = renderToStaticMarkup(createElement(ProfileDetails, { profile: await service.getOwnProfile(actor, now) }));
  for (const value of ["Not declared", "Draft", "Test Advisor", "profile.advisor@guc.edu.eg", "ready for student review"]) assert.ok(student.includes(value));
  assert.equal(student.includes("<input"), false);
  const staff = renderToStaticMarkup(createElement(ProfileDetails, { profile: { role: "administrator", fullName: "Admin", email: "admin@guc.edu.eg", student: null } }));
  assert.ok(staff.includes("Account details"));
  assert.equal(staff.includes("Student details"), false);
  assert.equal(staff.includes("Assigned advisor"), false);
});
