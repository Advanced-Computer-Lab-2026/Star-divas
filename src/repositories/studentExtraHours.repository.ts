import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import type { ExtraHoursQuery, StudentExtraHoursChoiceRepositoryPort, StudentExtraHoursRepositoryPort } from "@/types/studentExtraHours.types";

function iso(value: unknown): unknown { return value instanceof Date ? value.toISOString() : value; }
export function extraHoursDetails(row: Record<string, unknown>) {
  return { id: String(row._id), academicYear: row.academicYear, season: row.season ?? null,
    requestedHours: row.requestedHours,
    courses: Array.isArray(row.courses) ? row.courses.map((course: Record<string, unknown> | null) => course && typeof course === "object" ? ({
      code: course.code, creditHours: course.creditHours, isRepeat: course.isRepeat,
      pricePerHour: course.pricePerHour, subtotal: course.subtotal,
    }) : course) : row.courses,
    totalCost: row.totalCost, coordinatorNote: row.coordinatorNote ?? null, resolvedAt: iso(row.resolvedAt ?? null),
    submittedAt: iso(row.submittedAt), settlementOption: row.settlementOption ?? null,
    settlementStatus: row.settlementStatus,
    paymentChoice: row.paymentChoice === undefined ? null : row.paymentChoice,
    paymentChoiceVersion: row.paymentChoiceVersion === undefined ? 0 : row.paymentChoiceVersion,
    gatewayPending: row.gatewayAttemptId != null && row.settlementStatus === "awaitingPaymentChoice",
    gatewayAttemptId: row.gatewayAttemptId ? String(row.gatewayAttemptId) : null,
    paymentReconciliationRequired: row.paymentReconciliationRequired === undefined ? false : row.paymentReconciliationRequired,
  };
}
const projection = { academicYear: 1, season: 1, requestedHours: 1, courses: 1, totalCost: 1,
  coordinatorNote: 1, resolvedAt: 1, submittedAt: 1, settlementOption: 1, settlementStatus: 1,
  paymentChoice: 1, paymentChoiceVersion: 1, gatewayAttemptId: 1, paymentReconciliationRequired: 1 };

export class StudentExtraHoursRepository implements StudentExtraHoursRepositoryPort, StudentExtraHoursChoiceRepositoryPort {
  async account(id: string) {
    await connectToDatabase();
    const row = await User.findById(id).select("role accountStatus studentId").lean().exec();
    return row ? { id: String(row._id), role: row.role, accountStatus: row.accountStatus, studentId: row.studentId } : null;
  }
  async approved(studentId: string, { limit, cursor }: ExtraHoursQuery) {
    const connection = await connectToDatabase();
    const database = connection.connection.db;
    if (!database) throw new Error("Database handle is unavailable.");
    // Reuse the documented collection without registering a second or incomplete writer model.
    const rows = await database.collection("extra_hours_requests").find({
      studentId, coordinatorDecision: "approved",
      ...(cursor ? { $or: [ { submittedAt: { $lt: new Date(cursor.submittedAt) } },
        { submittedAt: new Date(cursor.submittedAt), _id: { $lt: new Types.ObjectId(cursor.id) } } ] } : {}),
    }, { projection })
      .sort({ submittedAt: -1, _id: -1 }).limit(limit + 1).toArray();
    return rows.map(extraHoursDetails);
  }
  async choiceRequest(studentId: string, id: string) {
    const connection = await connectToDatabase();
    const database = connection.connection.db;
    if (!database) throw new Error("Database handle is unavailable.");
    const row = await database.collection("extra_hours_requests").findOne({ _id: new Types.ObjectId(id), studentId },
      { projection: { ...projection, coordinatorDecision: 1, financialRecordId: 1, reversedAt: 1 } });
    return row ? { details: extraHoursDetails(row), coordinatorDecision: row.coordinatorDecision, financialRecordId: row.financialRecordId,
      reversedAt: row.reversedAt, settlementOption: row.settlementOption } : null;
  }
  async saveChoice(input: Parameters<StudentExtraHoursChoiceRepositoryPort["saveChoice"]>[0]) {
    const connection = await connectToDatabase();
    const database = connection.connection.db;
    if (!database) throw new Error("Database handle is unavailable.");
    return connection.connection.transaction(async session => {
    const result = await database.collection("extra_hours_requests").updateOne({
      _id: new Types.ObjectId(input.requestId), studentId: input.studentId, coordinatorDecision: "approved",
      settlementStatus: "awaitingPaymentChoice", financialRecordId: null, reversedAt: null, settlementOption: null, gatewayAttemptId: null,
      paymentReconciliationRequired: { $ne: true },
      ...(input.expectedVersion === 0 ? { $or: [{ paymentChoiceVersion: 0 }, { paymentChoiceVersion: { $exists: false } }] } :
        { paymentChoiceVersion: input.expectedVersion }),
    }, { $set: { paymentChoice: input.choice, paymentChoiceUpdatedAt: input.now, updatedAt: input.now }, $inc: { paymentChoiceVersion: 1 } }, { session });
    if (result.modifiedCount === 1) await database.collection("extra_hours_choice_history").insertOne({ requestId: new Types.ObjectId(input.requestId), studentId: input.studentId, choice: input.choice, version: input.expectedVersion + 1, at: input.now }, { session });
    return result.modifiedCount === 1;
    });
  }
}
export const studentExtraHoursRepository = new StudentExtraHoursRepository();
