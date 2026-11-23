import type { IUserDocument } from "@/models/User";
import {
  termRepository,
  TermRepository,
} from "@/repositories/term.repository";
import type { AcademicTerm, AcademicTermInput } from "@/types/term.types";
import { dateOnlyToUtcDate, dateToDateOnly } from "@/utils/termDates";
import type {
  CreateTermInput,
  UpdateTermDatesInput,
} from "@/validators/term.validator";

export class TermAuthenticationError extends Error {}
export class TermAuthorizationError extends Error {}
export class TermConflictError extends Error {}
export class TermNotFoundError extends Error {}
export class TermDateRangeError extends Error {}

function assertDatesMatchAcademicYear(
  academicYear: string,
  termStart: Date,
  termEnd: Date
): void {
  const [firstYear, secondYear] = academicYear.split("/").map(Number);
  const permittedYears = new Set([firstYear, secondYear]);
  if (
    secondYear !== firstYear + 1
    || !permittedYears.has(termStart.getUTCFullYear())
    || !permittedYears.has(termEnd.getUTCFullYear())
  ) {
    throw new TermDateRangeError(
      `Term dates must fall within academic year ${academicYear}`
    );
  }
}

function assertAdministrator(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new TermAuthenticationError("Authentication required");
  }
  if (actor.role !== "administrator") {
    throw new TermAuthorizationError("Administrator access is required");
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function toAcademicTerm(term: {
  _id: { toString(): string };
  academicYear: string;
  season: AcademicTermInput["season"];
  termStart: Date;
  termEnd: Date;
  teachingStart: Date;
  teachingEnd: Date;
  advisingDeadline: Date;
  swapDeadline: Date;
}): AcademicTerm {
  return {
    id: term._id.toString(),
    academicYear: term.academicYear,
    season: term.season,
    termStart: dateToDateOnly(term.termStart),
    termEnd: dateToDateOnly(term.termEnd),
    teachingStart: dateToDateOnly(term.teachingStart),
    teachingEnd: dateToDateOnly(term.teachingEnd),
    advisingDeadline: dateToDateOnly(term.advisingDeadline),
    swapDeadline: dateToDateOnly(term.swapDeadline),
  };
}

export class TermService {
  constructor(private readonly terms: TermRepository = termRepository) {}

  /** Authorizes term writes before the request body is parsed. */
  authorizeTermManagement(actor: IUserDocument | null): void {
    assertAdministrator(actor);
  }

  async listTerms(actor: IUserDocument | null): Promise<AcademicTerm[]> {
    if (!actor || actor.accountStatus !== "active") {
      throw new TermAuthenticationError("Authentication required");
    }
    if (!["administrator", "advisor", "coordinator"].includes(actor.role)) {
      throw new TermAuthorizationError("Staff access is required");
    }
    const terms = await this.terms.findAll();
    return terms.map(toAcademicTerm);
  }

  async createTerm(
    input: CreateTermInput,
    actor: IUserDocument | null
  ): Promise<AcademicTerm> {
    assertAdministrator(actor);

    const existing = await this.terms.findByAcademicYearAndSeason(
      input.academicYear,
      input.season
    );
    if (existing) {
      throw new TermConflictError(
        `A ${input.season} term already exists for ${input.academicYear}`
      );
    }

    const termStart = dateOnlyToUtcDate(input.termStart);
    const termEnd = dateOnlyToUtcDate(input.termEnd);
    assertDatesMatchAcademicYear(input.academicYear, termStart, termEnd);
    const overlap = await this.terms.findOverlapping(termStart, termEnd);
    if (overlap) {
      throw new TermConflictError(
        `Term dates overlap ${overlap.academicYear} ${overlap.season}`
      );
    }

    try {
      const term = await this.terms.create({
        academicYear: input.academicYear,
        season: input.season,
        termStart,
        termEnd,
        teachingStart: dateOnlyToUtcDate(input.teachingStart),
        teachingEnd: dateOnlyToUtcDate(input.teachingEnd),
        advisingDeadline: dateOnlyToUtcDate(input.advisingDeadline),
        swapDeadline: dateOnlyToUtcDate(input.swapDeadline),
      });
      return toAcademicTerm(term);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new TermConflictError(
          `A ${input.season} term already exists for ${input.academicYear}`
        );
      }
      throw error;
    }
  }

  async updateTermDates(
    id: string,
    input: UpdateTermDatesInput,
    actor: IUserDocument | null
  ): Promise<AcademicTerm> {
    assertAdministrator(actor);

    const existing = await this.terms.findById(id);
    if (!existing) throw new TermNotFoundError("Academic term not found");
    const termStart = dateOnlyToUtcDate(input.termStart);
    const termEnd = dateOnlyToUtcDate(input.termEnd);
    assertDatesMatchAcademicYear(existing.academicYear, termStart, termEnd);
    const overlap = await this.terms.findOverlapping(termStart, termEnd, id);
    if (overlap) {
      throw new TermConflictError(
        `Term dates overlap ${overlap.academicYear} ${overlap.season}`
      );
    }

    const term = await this.terms.updateDates(id, {
      termStart,
      termEnd,
      teachingStart: dateOnlyToUtcDate(input.teachingStart),
      teachingEnd: dateOnlyToUtcDate(input.teachingEnd),
      advisingDeadline: dateOnlyToUtcDate(input.advisingDeadline),
      swapDeadline: dateOnlyToUtcDate(input.swapDeadline),
    });
    if (!term) throw new TermNotFoundError("Academic term not found");
    return toAcademicTerm(term);
  }
}

export const termService = new TermService();
