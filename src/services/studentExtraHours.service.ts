import { FORMAT_PATTERNS } from "@/constants";
import type { ApprovedExtraHoursPage, ExtraHoursActor, ExtraHoursQuery, StudentExtraHoursRepositoryPort } from "@/types/studentExtraHours.types";
import { approvedExtraHoursSchema } from "@/validators/studentExtraHours.validator";

export class StudentExtraHoursAuthenticationError extends Error {}
export class StudentExtraHoursAccessError extends Error {}
export class StudentExtraHoursCursorError extends Error {}
export class StudentExtraHoursDataError extends Error {
  constructor() { super("Your extra-hours request details are unavailable. Please contact university administration."); }
}
export class StudentExtraHoursService {
  constructor(private readonly repository: StudentExtraHoursRepositoryPort) {}
  async list(actor: ExtraHoursActor | null, query: ExtraHoursQuery): Promise<ApprovedExtraHoursPage> {
    if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) {
      throw new StudentExtraHoursAuthenticationError("Sign in to view your extra-hours requests.");
    }
    if (actor.role !== "advisingStudent") throw new StudentExtraHoursAccessError("Only Advising Students can view their approved extra-hours requests.");
    const account = await this.repository.account(actor.userId);
    if (!account || account.id !== actor.userId || account.accountStatus !== "active") {
      throw new StudentExtraHoursAuthenticationError("Sign in to view your extra-hours requests.");
    }
    if (account.role !== "advisingStudent") throw new StudentExtraHoursAccessError("Your account cannot access this page.");
    if (!account.studentId || !FORMAT_PATTERNS.STUDENT_ID.test(account.studentId)) throw new StudentExtraHoursDataError();
    if (query.cursor && (query.cursor.userId !== actor.userId || query.cursor.studentId !== account.studentId)) {
      throw new StudentExtraHoursCursorError("Refresh your extra-hours requests to continue.");
    }
    const rows = await this.repository.approved(account.studentId, query);
    const items = rows.slice(0, query.limit).map(row => {
      const parsed = approvedExtraHoursSchema.safeParse(row);
      if (!parsed.success) throw new StudentExtraHoursDataError();
      return parsed.data;
    });
    const last = items.at(-1);
    return { items, nextCursor: rows.length > query.limit && last ? Buffer.from(JSON.stringify({
      version: 1, userId: actor.userId, studentId: account.studentId, submittedAt: last.submittedAt, id: last.id,
    })).toString("base64url") : null };
  }
}
