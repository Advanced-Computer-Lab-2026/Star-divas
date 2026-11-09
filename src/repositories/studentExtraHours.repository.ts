import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import type { ExtraHoursQuery, StudentExtraHoursRepositoryPort } from "@/types/studentExtraHours.types";

function iso(value: unknown): unknown { return value instanceof Date ? value.toISOString() : value; }

export class StudentExtraHoursRepository implements StudentExtraHoursRepositoryPort {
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
    }, { projection: { academicYear: 1, season: 1, requestedHours: 1, courses: 1, totalCost: 1,
      coordinatorNote: 1, resolvedAt: 1, submittedAt: 1, settlementOption: 1, settlementStatus: 1 } })
      .sort({ submittedAt: -1, _id: -1 }).limit(limit + 1).toArray();
    return rows.map(row => ({ id: String(row._id), academicYear: row.academicYear, season: row.season ?? null,
      requestedHours: row.requestedHours,
      courses: Array.isArray(row.courses) ? row.courses.map((course: Record<string, unknown> | null) => course && typeof course === "object" ? ({
        code: course.code, creditHours: course.creditHours, isRepeat: course.isRepeat,
        pricePerHour: course.pricePerHour, subtotal: course.subtotal,
      }) : course) : row.courses,
      totalCost: row.totalCost, coordinatorNote: row.coordinatorNote ?? null, resolvedAt: iso(row.resolvedAt ?? null),
      submittedAt: iso(row.submittedAt), settlementOption: row.settlementOption ?? null,
      // Missing settlement state is invalid financial data; do not invent a payable state.
      settlementStatus: row.settlementStatus,
    }));
  }
}
export const studentExtraHoursRepository = new StudentExtraHoursRepository();
