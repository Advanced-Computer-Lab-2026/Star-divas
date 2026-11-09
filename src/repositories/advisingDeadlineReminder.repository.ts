/**
 * File overview: Database reads and reminder bookkeeping for requirement 121.
 */
import "server-only";
import { Types } from "mongoose";
import type { AdvisingReminderStage } from "@/constants";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { AdvisingDeadlineReminder } from "@/models/AdvisingDeadlineReminder";
import type {
  AdvisingReminderRepository as AdvisingReminderRepositoryContract,
  ReminderRecord,
  ReminderStaff,
  ReminderStudent,
  ReminderTerm,
} from "@/types/advisingReminder.types";

interface TermRow { _id: Types.ObjectId; academicYear: string; season: string; advisingDeadline: Date | string }
interface UserRow { _id: Types.ObjectId; fullName: string; email: string; role: string; studentId?: string; assignedAdvisorId?: Types.ObjectId | null }

function dateOnly(value: Date | string): string | null {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function staff(row: UserRow, role: ReminderStaff["role"]): ReminderStaff {
  return { id: String(row._id), fullName: row.fullName, email: row.email, role };
}

export class AdvisingDeadlineReminderRepository implements AdvisingReminderRepositoryContract {
  async findTermsWithDeadlineBetween(fromDate: string, toDate: string): Promise<ReminderTerm[]> {
    const db = await getDatabase();
    const terms = await db.collection<TermRow>("terms").find(
      { advisingDeadline: { $gte: new Date(`${fromDate}T00:00:00.000Z`), $lte: new Date(`${toDate}T23:59:59.999Z`) } },
      { projection: { academicYear: 1, season: 1, advisingDeadline: 1 } },
    ).toArray();
    return terms.flatMap((term) => {
      const advisingDeadline = dateOnly(term.advisingDeadline);
      return advisingDeadline
        ? [{ id: String(term._id), academicYear: term.academicYear, season: term.season, advisingDeadline }]
        : [];
    });
  }

  async findAdvisingStudents(termId: string): Promise<ReminderStudent[]> {
    const db = await getDatabase();
    const [students, schedules] = await Promise.all([
      db.collection<UserRow>("users").find(
        { role: "advisingStudent", accountStatus: "active" },
        { projection: { studentId: 1, fullName: 1, assignedAdvisorId: 1 } },
      ).toArray(),
      db.collection<{ studentId: string; status: string }>("schedules").find(
        { term: new Types.ObjectId(termId) },
        { projection: { _id: 0, studentId: 1, status: 1 } },
      ).toArray(),
    ]);
    const statusByStudent = new Map(schedules.map((schedule) => [schedule.studentId, schedule.status]));
    return students.filter((student) => student.studentId).map((student) => ({
      studentId: student.studentId as string,
      fullName: student.fullName,
      assignedAdvisorId: student.assignedAdvisorId ? String(student.assignedAdvisorId) : null,
      scheduleStatus: statusByStudent.get(student.studentId as string) ?? "notStarted",
    }));
  }

  async findActiveAdvisors(ids: string[]): Promise<ReminderStaff[]> {
    if (!ids.length) return [];
    const db = await getDatabase();
    const rows = await db.collection<UserRow>("users").find(
      { _id: { $in: ids.map((id) => new Types.ObjectId(id)) }, role: "advisor", accountStatus: "active", inAdvisingSystem: true },
      { projection: { fullName: 1, email: 1, role: 1 } },
    ).toArray();
    return rows.map((row) => staff(row, "advisor"));
  }

  async findActiveCoordinators(): Promise<ReminderStaff[]> {
    const db = await getDatabase();
    const rows = await db.collection<UserRow>("users").find(
      { role: "coordinator", accountStatus: "active" },
      { projection: { fullName: 1, email: 1, role: 1 } },
    ).toArray();
    return rows.map((row) => staff(row, "coordinator"));
  }

  async findReminder(recipientId: string, termId: string, deadline: string, stage: AdvisingReminderStage): Promise<ReminderRecord | null> {
    await connectToDatabase();
    const row = await AdvisingDeadlineReminder.findOne({
      recipientId: new Types.ObjectId(recipientId), term: new Types.ObjectId(termId), deadline, stage,
    }, { emailStatus: 1, emailAttempts: 1 }).lean().exec();
    return row ? { emailStatus: row.emailStatus, emailAttempts: row.emailAttempts ?? 0 } : null;
  }

  async ensureReminder(input: {
    recipientId: string; recipientRole: ReminderStaff["role"]; termId: string; deadline: string;
    stage: AdvisingReminderStage; openCount: number; notificationId: string; emailStatus: ReminderRecord["emailStatus"];
  }): Promise<ReminderRecord> {
    await connectToDatabase();
    const filter = {
      recipientId: new Types.ObjectId(input.recipientId), term: new Types.ObjectId(input.termId),
      deadline: input.deadline, stage: input.stage,
    };
    const insert = {
      ...filter, recipientRole: input.recipientRole, openCount: input.openCount,
      notificationId: new Types.ObjectId(input.notificationId), emailStatus: input.emailStatus, emailAttempts: 0,
    };
    try {
      const row = await AdvisingDeadlineReminder.findOneAndUpdate(filter, { $setOnInsert: insert }, {
        upsert: true, returnDocument: "after", runValidators: true,
      }).lean().exec();
      return { emailStatus: row!.emailStatus, emailAttempts: row!.emailAttempts ?? 0 };
    } catch (error) {
      // Two checks may race on the unique index; the stored row wins.
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        const row = await AdvisingDeadlineReminder.findOne(filter).lean().exec();
        if (row) return { emailStatus: row.emailStatus, emailAttempts: row.emailAttempts ?? 0 };
      }
      throw error;
    }
  }

  async recordEmail(recipientId: string, termId: string, deadline: string, stage: AdvisingReminderStage, result: {
    status: "sent" | "failed"; messageId?: string; error?: string;
  }): Promise<void> {
    await connectToDatabase();
    await AdvisingDeadlineReminder.updateOne(
      { recipientId: new Types.ObjectId(recipientId), term: new Types.ObjectId(termId), deadline, stage },
      {
        $set: {
          emailStatus: result.status,
          emailMessageId: result.messageId ?? null,
          emailError: result.error?.slice(0, 500) ?? null,
          emailedAt: result.status === "sent" ? new Date() : null,
        },
        $inc: { emailAttempts: 1 },
      },
    ).exec();
  }
}

export const advisingDeadlineReminderRepository = new AdvisingDeadlineReminderRepository();
