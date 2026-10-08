import assert from "node:assert/strict";
import test from "node:test";
import type { IUserDocument } from "@/models/User";
import type { TermRepository } from "@/repositories/term.repository";
import {
  TermAuthenticationError,
  TermAuthorizationError,
  TermConflictError,
  TermNotFoundError,
  TermService,
} from "@/services/term.service";
import {
  cairoDateString,
  isDeadlinePassed,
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

test("validates the term date fields and teaching window", () => {
  assert.equal(createTermSchema.safeParse(validTerm).success, true);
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
    service.listTerms({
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
    updateDates: async () => null,
  } as never);

  await assert.rejects(
    service.updateTermDates("unknown-term", validTermDates, administrator),
    TermNotFoundError
  );
});
