import { FORMAT_PATTERNS } from "@/constants";
import type { StudentPaymentsActor, StudentPaymentsPage, StudentPaymentsQuery, StudentPaymentsRepositoryPort } from "@/types/studentPayments.types";
import { studentPaymentStoredRecordSchema } from "@/validators/studentPayments.validator";
export class StudentPaymentsError extends Error {
  constructor(public readonly code: "authentication" | "access" | "input" | "unavailable", message: string) { super(message); }
}
function fail(code: StudentPaymentsError["code"], message: string): never { throw new StudentPaymentsError(code, message); }
export class StudentPaymentsService {
  constructor(private readonly repository: StudentPaymentsRepositoryPort) {}
  async list(actor: StudentPaymentsActor | null, query: StudentPaymentsQuery): Promise<StudentPaymentsPage> {
    if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) fail("authentication", "Sign in to view your payment and charge history.");
    if (actor.role !== "advisingStudent") fail("access", "Payment and charge history is available only to the owning Advising Student.");
    const account = await this.repository.account(actor.userId);
    if (!account || account.id !== actor.userId || account.accountStatus !== "active") fail("authentication", "Sign in to continue.");
    if (account.role !== "advisingStudent") fail("access", "Your account cannot access student payment history.");
    if (!account.studentId || !FORMAT_PATTERNS.STUDENT_ID.test(account.studentId)) fail("unavailable", "Your student ID is unavailable. Contact university administration.");
    const studentId = account.studentId;
    if (query.cursor && (query.cursor.userId !== account.id || query.cursor.studentId !== studentId ||
        query.cursor.method !== (query.method ?? null) || query.cursor.status !== (query.status ?? null))) fail("input", "Your account or filters changed. Refresh payment history to continue.");
    const rows = await this.repository.records(studentId, query);
    const items = rows.slice(0, query.limit).map(row => {
      const parsed = studentPaymentStoredRecordSchema.safeParse(row);
      if (!parsed.success || parsed.data.studentId !== studentId || parsed.data.linkedStudentId !== studentId ||
          (query.method && parsed.data.method !== query.method) || (query.status && parsed.data.status !== query.status)) {
        fail("unavailable", "Some payment records are incomplete or incorrectly linked. Contact university administration.");
      }
      const { linkedStudentId, ...item } = parsed.data;
      void linkedStudentId;
      return item;
    });
    const last = items.at(-1);
    return { items, nextCursor: rows.length > query.limit && last ? Buffer.from(JSON.stringify({ version: 1, userId: account.id,
      studentId, method: query.method ?? null, status: query.status ?? null, createdAt: last.createdAt, id: last.id })).toString("base64url") : null };
  }
}
