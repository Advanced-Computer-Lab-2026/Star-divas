import { FORMAT_PATTERNS } from "@/constants";
import { REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import { historyEventSchema, extraHoursHistoryRecordSchema, extraHoursHistoryRequestSchema } from "@/validators/extraHoursHistory.validator";
import type { ExtraHoursHistoryRepositoryPort, HistoryActor, HistoryDetail, HistoryPage, HistoryQuery, HistoryRecordsQuery, HistoryRequest } from "@/types/extraHoursHistory.types";
export class ExtraHoursHistoryError extends Error {
  constructor(public readonly code: "authentication" | "access" | "input" | "notFound" | "unavailable", message: string) { super(message); }
}
function fail(code: ExtraHoursHistoryError["code"], message: string): never { throw new ExtraHoursHistoryError(code, message); }
export class ExtraHoursHistoryService {
  constructor(private readonly repository: ExtraHoursHistoryRepositoryPort) {}
  private async account(actor: HistoryActor | null) {
    if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) fail("authentication", "Sign in to view extra-hours history.");
    if (!["advisingStudent", "advisor", "coordinator"].includes(actor.role)) fail("access", "Your role cannot view extra-hours decision history.");
    const account = await this.repository.account(actor.userId);
    if (!account || account.id !== actor.userId || account.accountStatus !== "active") fail("authentication", "Sign in to continue.");
    if (account.role !== actor.role) fail("access", "Your role changed. Sign in again.");
    if (account.role === "advisor" && account.inAdvisingSystem !== true) fail("access", REMOVED_ADVISOR_MESSAGE);
    return account;
  }
  private async student(studentId: string, account: { id: string; role: string }) {
    const student = await this.repository.student(studentId);
    if (student?.role !== "advisingStudent" || (account.role === "advisor" && student.assignedAdvisorId !== account.id)) fail("notFound", "Advising student not found or not assigned to you.");
  }
  private parse(row: unknown): HistoryRequest {
    const result = extraHoursHistoryRequestSchema.safeParse(row);
    if (!result.success) fail("unavailable", "Request history is incomplete. Contact university administration.");
    return result.data;
  }
  private checkCursor(query: HistoryQuery | HistoryRecordsQuery, userId: string, studentId: string, requestId: string | null, decision: HistoryQuery["decision"] = undefined) {
    if (query.cursor && (query.cursor.userId !== userId || query.cursor.studentId !== studentId || query.cursor.requestId !== requestId ||
        query.cursor.decision !== (decision ?? null))) fail("input", "The history selection changed. Refresh to continue.");
  }
  private cursor(userId: string, studentId: string, requestId: string | null, decision: HistoryQuery["decision"], at: string, id: string) {
    return Buffer.from(JSON.stringify({ userId, studentId, requestId, decision: decision ?? null, at, id })).toString("base64url");
  }
  async list(actor: HistoryActor | null, query: HistoryQuery): Promise<HistoryPage> {
    const account = await this.account(actor);
    if (account.role === "advisingStudent" && query.studentId !== undefined) fail("access", "Students may view only their own history.");
    const studentId = account.role === "advisingStudent" ? account.studentId : query.studentId;
    if (!studentId || !FORMAT_PATTERNS.STUDENT_ID.test(studentId)) fail("input", "Enter an advising student's university ID.");
    if (account.role !== "advisingStudent") await this.student(studentId, account);
    this.checkCursor(query, account.id, studentId, null, query.decision);
    const rows = await this.repository.list(studentId, query);
    const items = rows.slice(0, query.limit).map(row => this.parse(row));
    if (items.some(item => item.studentId !== studentId)) fail("unavailable", "Request history is unavailable.");
    const last = items.at(-1);
    return { items, nextCursor: rows.length > query.limit && last ? this.cursor(account.id, studentId, null, query.decision, last.submittedAt, last.id) : null };
  }
  async detail(actor: HistoryActor | null, id: string, query: HistoryRecordsQuery): Promise<HistoryDetail> {
    const account = await this.account(actor);
    // The student scope is passed into the query, so foreign existence is never disclosed.
    const studentId = account.role === "advisingStudent" ? account.studentId : undefined;
    if (account.role === "advisingStudent" && (!studentId || !FORMAT_PATTERNS.STUDENT_ID.test(studentId))) fail("unavailable", "Your student details are unavailable.");
    // Authorized staff read the request, then verify it belongs to an advising student.
    const row = await this.repository.request(studentId, id);
    if (!row) fail("notFound", "Extra-hours request not found.");
    const request = this.parse(row);
    if (request.id !== id) fail("unavailable", "Request history is unavailable.");
    if (studentId && request.studentId !== studentId) fail("notFound", "Extra-hours request not found.");
    if (!studentId) await this.student(request.studentId, account);
    this.checkCursor(query, account.id, request.studentId, request.id);
    const rows = await this.repository.records(request.studentId, id, query);
    const records = rows.slice(0, query.limit).map(row => {
      const parsed = extraHoursHistoryRecordSchema.safeParse(row);
      if (!parsed.success || parsed.data.studentId !== request.studentId || parsed.data.requestId !== id) fail("unavailable", "Settlement history is incomplete. Contact university administration.");
      return parsed.data;
    });
    const last = records.at(-1);
    const events = await this.repository.timeline(request.studentId, id, query.timelinePage ?? 1);
    const timeline = events.slice(0, 20).map(event => { const parsed = historyEventSchema.safeParse(event); if (!parsed.success) fail("unavailable", "Request timeline is unavailable."); return parsed.data; });
    return { request, records, timeline, timelineHasMore: events.length > 20, nextCursor: rows.length > query.limit && last ? this.cursor(account.id, request.studentId, id, undefined, last.createdAt, last.id) : null };
  }
}
