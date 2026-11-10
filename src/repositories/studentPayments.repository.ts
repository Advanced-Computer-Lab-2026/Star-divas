import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { FinancialRecord } from "@/models/FinancialRecord";
import { User } from "@/models/User";
import type { StudentPaymentsQuery, StudentPaymentsRepositoryPort } from "@/types/studentPayments.types";
const iso = (value: unknown): unknown => value instanceof Date ? value.toISOString() : value ?? null;
export class StudentPaymentsRepository implements StudentPaymentsRepositoryPort {
  async account(id: string) {
    await connectToDatabase();
    const row = await User.findById(id).select("role accountStatus studentId").lean().exec();
    return row ? { id: String(row._id), role: row.role, accountStatus: row.accountStatus, studentId: row.studentId } : null;
  }
  async records(studentId: string, query: StudentPaymentsQuery) {
    const db = (await connectToDatabase()).connection.db;
    if (!db) throw new Error("Database handle is unavailable.");
    const rows = await FinancialRecord.find({ studentId, extraHoursRequestId: { $type: "objectId" },
      ...(query.method ? { settlementOption: query.method } : {}), ...(query.status ? { status: query.status } : {}),
      ...(query.cursor ? { $or: [{ createdAt: { $lt: new Date(query.cursor.createdAt) } },
        { createdAt: new Date(query.cursor.createdAt), _id: { $lt: new Types.ObjectId(query.cursor.id) } }] } : {}),
    }).select("studentId extraHoursRequestId recordType status settlementOption amount currency referenceNumber installmentPeriod confirmedAt createdAt reversedAt reversalReason")
      .sort({ createdAt: -1, _id: -1 }).limit(query.limit + 1).lean().exec();
    // Check the bounded page's links in one query. Broken/foreign references must not disappear silently.
    const requestIds = rows.map(row => row.extraHoursRequestId).filter((id): id is Types.ObjectId => id != null);
    const requests = await db.collection("extra_hours_requests").find({ _id: { $in: requestIds } },
      { projection: { studentId: 1 } }).toArray();
    const owners = new Map(requests.map(row => [String(row._id), row.studentId]));
    return rows.map(row => ({ id: String(row._id), requestId: String(row.extraHoursRequestId), studentId: row.studentId,
      linkedStudentId: owners.get(String(row.extraHoursRequestId)) ?? null, recordType: row.recordType, status: row.status,
      method: row.settlementOption, amount: row.amount, currency: row.currency, reference: row.referenceNumber,
      installment: row.installmentPeriod ?? null, createdAt: iso(row.createdAt), confirmedAt: iso(row.confirmedAt),
      reversedAt: iso(row.reversedAt), reversalReason: row.reversalReason ?? null }));
  }
}
export const studentPaymentsRepository = new StudentPaymentsRepository();
