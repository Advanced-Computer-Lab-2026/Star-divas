import "server-only";
import { Types } from "mongoose";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { FinancialRecord } from "@/models/FinancialRecord";
import { User } from "@/models/User";
import type {
  ExtraHoursFinancialRecordProjection,
  ExtraHoursFinancialRecordQuery,
  ExtraHoursFinancialRecordReadRepository,
} from "@/types/extraHoursFinancialRecord.types";
import {
  buildExtraHoursFinancialRecordSearchConditions,
  cairoDateRange,
} from "@/utils/extraHoursFinancialRecords.utils";

export class ExtraHoursFinancialRecordRepository implements ExtraHoursFinancialRecordReadRepository {
  async findAccount(userId: string) {
    await connectToDatabase();
    const user = await User.findById(userId).select("_id role accountStatus").lean().exec();
    return user ? {
      id: String(user._id),
      role: user.role,
      accountStatus: user.accountStatus,
    } : null;
  }

  async findRecords(query: ExtraHoursFinancialRecordQuery): Promise<ExtraHoursFinancialRecordProjection[]> {
    await connectToDatabase();
    const cursor = query.cursor;
    const searchConditions: Record<string, unknown>[] = query.search
      ? buildExtraHoursFinancialRecordSearchConditions(query.search).map(condition =>
        "extraHoursRequestId" in condition
          ? { extraHoursRequestId: new Types.ObjectId(condition.extraHoursRequestId) }
          : condition)
      : [];
    const createdAt = cairoDateRange(query.fromDate, query.toDate);

    const records = await FinancialRecord.find({
      extraHoursRequestId: { $type: "objectId" },
      ...(createdAt ? { createdAt } : {}),
      ...(query.settlementOption ? { settlementOption: query.settlementOption } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(searchConditions.length || cursor ? {
        $and: [
          ...(searchConditions.length ? [{ $or: searchConditions }] : []),
          ...(cursor ? [{ $or: [
            { createdAt: { $lt: new Date(cursor.createdAt) } },
            { createdAt: new Date(cursor.createdAt), _id: { $lt: new Types.ObjectId(cursor.id) } },
          ] }] : []),
        ],
      } : {}),
    }).select("_id studentId extraHoursRequestId amount currency settlementOption referenceNumber installmentPeriod recordType status reversalReason reversedBy reversedAt createdAt")
      .sort({ createdAt: -1, _id: -1 }).limit(query.limit + 1).lean().exec();

    if (!records.length) return [];

    const requestIds = records.flatMap(record => record.extraHoursRequestId ? [record.extraHoursRequestId] : []);
    const studentIds = [...new Set(records.map(record => record.studentId))];
    const database = await getDatabase();
    const [requests, students] = await Promise.all([
      database.collection("extra_hours_requests")
        .find({ _id: { $in: requestIds } }, { projection: { studentId: 1, requestedHours: 1 } }).toArray(),
      User.find({ studentId: { $in: studentIds } }).select("studentId fullName").lean().exec(),
    ]);

    const requestById = new Map(requests.map(request => [String(request._id), request]));
    const studentById = new Map(students.map(student => [student.studentId!, student]));
    return records.map(record => {
      const request = record.extraHoursRequestId
        ? requestById.get(String(record.extraHoursRequestId))
        : undefined;
      const student = studentById.get(record.studentId);
      return {
        id: String(record._id),
        studentId: record.studentId,
        studentName: student?.fullName ?? null,
        extraHoursRequestId: record.extraHoursRequestId ? String(record.extraHoursRequestId) : "",
        requestStudentId: typeof request?.studentId === "string" ? request.studentId : null,
        requestedHours: typeof request?.requestedHours === "number" ? request.requestedHours : null,
        amount: record.amount,
        currency: record.currency,
        settlementOption: record.settlementOption,
        referenceNumber: record.referenceNumber,
        installmentPeriod: record.installmentPeriod ?? null,
        recordType: record.recordType,
        status: record.status,
        reversalReason: record.reversalReason ?? null,
        reversedBy: record.reversedBy ? String(record.reversedBy) : null,
        reversedAt: record.reversedAt ?? null,
        createdAt: record.createdAt,
      };
    });
  }
}

export const extraHoursFinancialRecordRepository = new ExtraHoursFinancialRecordRepository();
