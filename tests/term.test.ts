import assert from "node:assert/strict";
import test from "node:test";
import { PATCH as updateTermRoute } from "@/app/api/terms/[id]/route";
import {
  GET as listTermsRoute,
  POST as createTermRoute,
} from "@/app/api/terms/route";
import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/session";
import type { IUserDocument } from "@/models/User";
import type { TermRepository } from "@/repositories/term.repository";
import { termRepository } from "@/repositories/term.repository";
import { userRepository } from "@/repositories/user.repository";
import {
  TermAuthenticationError,
  TermAuthorizationError,
  TermConflictError,
  TermDateRangeError,
  TermNotFoundError,
  TermService,
} from "@/services/term.service";
import {
  cairoDateString,
  isDeadlinePassed,
  pickDefaultTerm,
} from "@/utils/termDates";
import {
  createTermSchema,
  updateTermDatesSchema,
} from "@/validators/term.validator";

const validTerm = {
  academicYear: "2026/2027",
  season: "Winter" as const,
  termStart: "2026-09-13",
  termEnd: "2027-01-21",
  teachingStart: "2026-09-20",
  teachingEnd: "2027-01-07",
  advisingDeadline: "2026-09-18",
  swapDeadline: "2026-09-25",
};

const validTermDates = {
  termStart: validTerm.termStart,
  termEnd: validTerm.termEnd,
  teachingStart: validTerm.teachingStart,
  teachingEnd: validTerm.teachingEnd,
  advisingDeadline: validTerm.advisingDeadline,
  swapDeadline: validTerm.swapDeadline,
};

const administrator = {
  fullName: "Admin User",
  email: "admin@guc.edu.eg",
  role: "administrator",
  accountStatus: "active",
} as unknown as IUserDocument;

test("forms default to the current, then next upcoming, then latest past term", () => {
  type Term = { id: string; termStart?: string; termEnd?: string };
  const past: Term = { id: "past", termStart: "2025-09-14", termEnd: "2026-01-22" };
  const current: Term = { id: "current", termStart: "2026-09-13", termEnd: "2027-01-21" };
  const soon: Term = { id: "soon", termStart: "2027-02-07", termEnd: "2027-06-10" };
  const farFuture: Term = { id: "far-future", termStart: "2099-06-01", termEnd: "2099-08-31" };
  const now = new Date("2026-10-11T09:00:00.000Z");

  assert.equal(pickDefaultTerm([farFuture, past, soon, current], now)?.id, "current");
  assert.equal(pickDefaultTerm([farFuture, past, soon], now)?.id, "soon");
  assert.equal(pickDefaultTerm<Term>([past, { id: "older", termStart: "2024-09-15", termEnd: "2025-01-23" }], now)?.id, "past");
  assert.equal(pickDefaultTerm<Term>([{ id: "undated" }, { id: "second" }], now)?.id, "undated");
  assert.equal(pickDefaultTerm([], now), undefined);
  assert.equal(
    pickDefaultTerm<Term>([{ id: "starts-today", termStart: "2026-10-11T00:00:00.000Z", termEnd: "2027-01-01" }, soon], now)?.id,
    "starts-today"
  );
});

test("validates the term date fields and teaching window", () => {
  assert.equal(createTermSchema.safeParse(validTerm).success, true);
  assert.equal(
    createTermSchema.safeParse({
      ...validTerm,
      academicYear: "2026/2028",
    }).success,
    false
  );
  assert.equal(
    createTermSchema.safeParse({
      ...validTerm,
      termStart: "2026-02-30",
    }).success,
    false
  );
  assert.equal(
    createTermSchema.safeParse({
      ...validTerm,
      teachingStart: "2026-09-12",
    }).success,
    false
  );
});

test("deadline dates remain valid through their calendar day in Cairo", () => {
  const deadline = new Date("2026-10-07T00:00:00.000Z");
  assert.equal(
    cairoDateString(new Date("2026-10-07T20:59:59.999Z")),
    "2026-10-07"
  );
  assert.equal(
    isDeadlinePassed(deadline, new Date("2026-10-07T20:59:59.999Z")),
    false
  );
  assert.equal(
    isDeadlinePassed(deadline, new Date("2026-10-07T21:00:00.000Z")),
    true
  );
});

test("creates and serializes a term as UTC date-only values", async () => {
  let savedTerm: Parameters<TermRepository["create"]>[0] | undefined;
  const service = new TermService({
    findByAcademicYearAndSeason: async () => null,
    findOverlapping: async () => null,
    create: async (input: Parameters<TermRepository["create"]>[0]) => {
      savedTerm = input;
      return {
        ...input,
        _id: { toString: () => "term-id" },
      } as never;
    },
  } as never);

  const created = await service.createTerm(validTerm, administrator);
  assert.equal(savedTerm?.termStart.toISOString(), "2026-09-13T00:00:00.000Z");
  assert.equal(created.termStart, "2026-09-13");
  assert.equal(created.swapDeadline, "2026-09-25");
});

test("restricts term management to active administrators", async () => {
  const service = new TermService({
    findAll: async () => [],
  } as never);

  await assert.rejects(service.listTerms(null), TermAuthenticationError);
  await assert.rejects(
    service.createTerm(validTerm, {
      ...administrator,
      role: "coordinator",
    } as IUserDocument),
    TermAuthorizationError
  );
  await assert.rejects(
    service.listTerms({
      ...administrator,
      accountStatus: "inactive",
    } as IUserDocument),
    TermAuthenticationError
  );
});

test("rejects an existing academic year and season", async () => {
  const service = new TermService({
    findByAcademicYearAndSeason: async () => ({ _id: "existing" }),
  } as never);

  await assert.rejects(
    service.createTerm(validTerm, administrator),
    TermConflictError
  );
});

test("rejects term dates outside the labelled academic year", async () => {
  const service = new TermService({
    findByAcademicYearAndSeason: async () => null,
  } as never);

  await assert.rejects(
    service.createTerm({
      ...validTerm,
      academicYear: "2030/2031",
    }, administrator),
    TermDateRangeError
  );
});

test("rejects creating an academic term whose date range overlaps another term", async () => {
  const service = new TermService({
    findByAcademicYearAndSeason: async () => null,
    findOverlapping: async () => ({ academicYear: "2025/2026", season: "Summer" }),
  } as never);

  await assert.rejects(
    service.createTerm(validTerm, administrator),
    (error: unknown) => error instanceof TermConflictError
      && error.message.includes("2025/2026 Summer")
  );
});

test("validates all replacement dates when updating a term", () => {
  assert.equal(updateTermDatesSchema.safeParse(validTermDates).success, true);
  assert.equal(
    updateTermDatesSchema.safeParse({
      ...validTermDates,
      swapDeadline: undefined,
    }).success,
    false
  );
});

test("updates dates for an existing term even after its deadline has passed", async () => {
  const updatedDates = {
    termStart: "2026-09-14",
    termEnd: "2027-01-22",
    teachingStart: "2026-09-21",
    teachingEnd: "2027-01-08",
    advisingDeadline: "2026-09-19",
    swapDeadline: "2026-09-26",
  };
  let updatedId = "";
  let savedDates: Parameters<TermRepository["updateDates"]>[1] | undefined;
  const service = new TermService({
    findById: async () => ({
      _id: { toString: () => "term-id" },
      academicYear: validTerm.academicYear,
    }),
    findOverlapping: async () => null,
    updateDates: async (
      id: string,
      dates: Parameters<TermRepository["updateDates"]>[1]
    ) => {
      updatedId = id;
      savedDates = dates;
      return {
        ...dates,
        academicYear: validTerm.academicYear,
        season: validTerm.season,
        _id: { toString: () => id },
      } as never;
    },
  } as never);

  const updated = await service.updateTermDates(
    "term-id",
    updatedDates,
    administrator
  );
  assert.equal(updatedId, "term-id");
  assert.equal(
    savedDates?.advisingDeadline.toISOString(),
    "2026-09-19T00:00:00.000Z"
  );
  assert.equal(updated.advisingDeadline, updatedDates.advisingDeadline);
  assert.equal(updated.academicYear, validTerm.academicYear);
  assert.equal(updated.season, validTerm.season);
});

test("reports an unknown term when date updates match no term", async () => {
  const service = new TermService({
    findById: async () => null,
  } as never);

  await assert.rejects(
    service.updateTermDates("unknown-term", validTermDates, administrator),
    TermNotFoundError
  );
});

test("rejects updating a term into another term's date range", async () => {
  const service = new TermService({
    findById: async () => ({
      _id: { toString: () => "term-id" },
      academicYear: validTerm.academicYear,
    }),
    findOverlapping: async () => ({ academicYear: "2027/2028", season: "Spring" }),
  } as never);

  await assert.rejects(
    service.updateTermDates("term-id", validTermDates, administrator),
    TermConflictError
  );
});

test("rejects updating a term with dates outside its academic year", async () => {
  const service = new TermService({
    findById: async () => ({
      _id: { toString: () => "term-id" },
      academicYear: "2030/2031",
    }),
  } as never);

  await assert.rejects(
    service.updateTermDates("term-id", validTermDates, administrator),
    TermDateRangeError
  );
});

test("term endpoints accept current signed administrator sessions only", async () => {
  const originalSessionSecret = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "term-route-test-secret";
  const originalFindById = userRepository.findById;
  const originalFindAll = termRepository.findAll;
  const originalFindByYearSeason = termRepository.findByAcademicYearAndSeason;
  const originalFindOverlapping = termRepository.findOverlapping;
  const originalFindTermById = termRepository.findById;
  const originalCreate = termRepository.create;
  const originalUpdateDates = termRepository.updateDates;
  const termDocument = {
    _id: { toString: () => "term-id" },
    ...validTerm,
    termStart: new Date(`${validTerm.termStart}T00:00:00.000Z`),
    termEnd: new Date(`${validTerm.termEnd}T00:00:00.000Z`),
    teachingStart: new Date(`${validTerm.teachingStart}T00:00:00.000Z`),
    teachingEnd: new Date(`${validTerm.teachingEnd}T00:00:00.000Z`),
    advisingDeadline: new Date(`${validTerm.advisingDeadline}T00:00:00.000Z`),
    swapDeadline: new Date(`${validTerm.swapDeadline}T00:00:00.000Z`),
  };
  const actors: Record<string, IUserDocument> = {
    admin: administrator,
    coordinator: {
      ...administrator,
      role: "coordinator",
    } as IUserDocument,
  };
  userRepository.findById = (async (id: string) =>
    actors[id] ?? null) as typeof userRepository.findById;
  termRepository.findAll = async () => [termDocument as never];
  termRepository.findByAcademicYearAndSeason = async () => null;
  termRepository.findOverlapping = async () => null;
  termRepository.findById = async () => termDocument as never;
  termRepository.create = async () => termDocument as never;
  termRepository.updateDates = async () => termDocument as never;

  function request(path: string, userId?: string, body?: unknown): Request {
    const headers = new Headers();
    if (userId) {
      const token = createSessionToken(
        userId,
        new Date(Date.now() + 60_000),
        undefined,
        userId === "coordinator" ? "coordinator" : "administrator"
      );
      headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);
    }
    if (body !== undefined) headers.set("content-type", "application/json");
    return new Request(`http://localhost:3000${path}`, {
      method: body === undefined ? "GET" : path.endsWith("/term-id") ? "PATCH" : "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  try {
    const unauthenticated = await listTermsRoute(request("/api/terms"));
    assert.equal(unauthenticated.status, 401);

    const forbidden = await listTermsRoute(
      request("/api/terms", "coordinator")
    );
    assert.equal(forbidden.status, 200);

    const unauthenticatedCreate = await createTermRoute(
      request("/api/terms", undefined, { academicYear: "bad" })
    );
    assert.equal(unauthenticatedCreate.status, 401);
    assert.equal((await unauthenticatedCreate.json()).details, undefined);

    const forbiddenCreate = await createTermRoute(
      request("/api/terms", "coordinator", { academicYear: "bad" })
    );
    assert.equal(forbiddenCreate.status, 403);
    assert.equal((await forbiddenCreate.json()).details, undefined);

    const forbiddenUpdate = await updateTermRoute(
      request("/api/terms/term-id", "coordinator", {}),
      { params: Promise.resolve({ id: "term-id" }) }
    );
    assert.equal(forbiddenUpdate.status, 403);

    const listed = await listTermsRoute(request("/api/terms", "admin"));
    assert.equal(listed.status, 200);
    assert.equal(listed.headers.get("cache-control"), "no-store");
    assert.equal((await listed.json()).data[0].id, "term-id");

    const created = await createTermRoute(
      request("/api/terms", "admin", validTerm)
    );
    assert.equal(created.status, 201);

    const updated = await updateTermRoute(
      request("/api/terms/term-id", "admin", validTermDates),
      { params: Promise.resolve({ id: "term-id" }) }
    );
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).data.id, "term-id");
  } finally {
    if (originalSessionSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = originalSessionSecret;
    }
    userRepository.findById = originalFindById;
    termRepository.findAll = originalFindAll;
    termRepository.findByAcademicYearAndSeason = originalFindByYearSeason;
    termRepository.findOverlapping = originalFindOverlapping;
    termRepository.findById = originalFindTermById;
    termRepository.create = originalCreate;
    termRepository.updateDates = originalUpdateDates;
  }
});

test("staff can read academic terms, while student reads and non-admin writes stay forbidden", async () => {
  const service = new TermService({ findAll: async () => [] } as never);
  for (const role of ["administrator", "advisor", "coordinator"] as const) {
    const actor = { ...administrator, role } as IUserDocument;
    assert.deepEqual(await service.listTerms(actor), []);
    if (role !== "administrator") {
      await assert.rejects(service.createTerm(validTerm, actor), TermAuthorizationError);
      await assert.rejects(service.updateTermDates("term-id", validTermDates, actor), TermAuthorizationError);
    }
  }
  for (const role of ["normalStudent", "advisingStudent"] as const) {
    await assert.rejects(service.listTerms({ ...administrator, role } as IUserDocument), TermAuthorizationError);
  }
});
