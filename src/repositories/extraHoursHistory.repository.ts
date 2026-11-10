import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { FinancialRecord } from "@/models/FinancialRecord";
import type { ExtraHoursHistoryRepositoryPort, HistoryQuery, HistoryRecordsQuery } from "@/types/extraHoursHistory.types";
const iso = (value: unknown): unknown => value instanceof Date ? value.toISOString() : value ?? null;
const projection = { studentId: 1, academicYear: 1, season: 1, requestedHours: 1, "courses.code": 1, "courses.creditHours": 1,
  coordinatorDecision: 1, coordinatorNote: 1, submittedAt: 1, resolvedAt: 1, settlementStatus: 1, settlementOption: 1,
  reversedAt: 1, reversalReason: 1, paymentReconciliationRequired: 1 };
function summary(row: Record<string, unknown>) {
  return { id: String(row._id), studentId: row.studentId, academicYear: row.academicYear, season: row.season ?? null,
    requestedHours: row.requestedHours, courses: row.courses, coordinatorDecision: row.coordinatorDecision,
    coordinatorNote: row.coordinatorNote ?? null, submittedAt: iso(row.submittedAt), resolvedAt: iso(row.resolvedAt),
    settlementStatus: row.settlementStatus ?? null, settlementOption: row.settlementOption ?? null,
    reversedAt: iso(row.reversedAt), reversalReason: row.reversalReason ?? null,
    paymentReconciliationRequired: row.paymentReconciliationRequired ?? false };
}
async function database() {
  const db = (await connectToDatabase()).connection.db;
  if (!db) throw new Error("Database handle is unavailable.");
  return db;
}
export class ExtraHoursHistoryRepository implements ExtraHoursHistoryRepositoryPort {
  async account(id: string) {
    await connectToDatabase();
    const row = await User.findById(id).select("role accountStatus studentId inAdvisingSystem").lean().exec();
    return row ? { id: String(row._id), role: row.role, accountStatus: row.accountStatus, studentId: row.studentId,
      inAdvisingSystem: row.inAdvisingSystem } : null;
  }
  async student(studentId: string) {
    await connectToDatabase();
    return User.findOne({ studentId }).select("role -_id").lean().exec();
  }
  async list(studentId: string, query: HistoryQuery) {
    const rows = await (await database()).collection("extra_hours_requests").find({ studentId,
      ...(query.decision ? { coordinatorDecision: query.decision } : {}),
      ...(query.cursor ? { $or: [{ submittedAt: { $lt: new Date(query.cursor.at) } },
        { submittedAt: new Date(query.cursor.at), _id: { $lt: new Types.ObjectId(query.cursor.id) } }] } : {}),
    }, { projection }).sort({ submittedAt: -1, _id: -1 }).limit(query.limit + 1).toArray();
    return rows.map(summary);
  }
  async request(studentId: string | undefined, id: string) {
    const row = await (await database()).collection("extra_hours_requests").findOne({ _id: new Types.ObjectId(id),
      ...(studentId === undefined ? {} : { studentId }) }, { projection });
    return row ? summary(row) : null;
  }
  async records(studentId: string, id: string, query: HistoryRecordsQuery) {
    await connectToDatabase();
    const rows = await FinancialRecord.find({ studentId, extraHoursRequestId: new Types.ObjectId(id),
      ...(query.cursor ? { $or: [{ createdAt: { $lt: new Date(query.cursor.at) } },
        { createdAt: new Date(query.cursor.at), _id: { $lt: new Types.ObjectId(query.cursor.id) } }] } : {}),
    }).select("studentId extraHoursRequestId recordType status settlementOption amount currency referenceNumber installmentPeriod confirmedAt createdAt reversedAt reversalReason")
      .sort({ createdAt: -1, _id: -1 }).limit(query.limit + 1).lean().exec();
    return rows.map(row => ({ id: String(row._id), requestId: String(row.extraHoursRequestId), studentId: row.studentId,
      recordType: row.recordType, status: row.status, method: row.settlementOption, amount: row.amount, currency: row.currency,
      reference: row.referenceNumber, installment: row.installmentPeriod ?? null, createdAt: iso(row.createdAt),
      confirmedAt: iso(row.confirmedAt), reversedAt: iso(row.reversedAt), reversalReason: row.reversalReason ?? null }));
  }
}
export const extraHoursHistoryRepository = new ExtraHoursHistoryRepository();
