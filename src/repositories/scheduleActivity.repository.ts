/**
 * File overview: Records and reads requirement 123–126 schedule activity
 * entries (processing and reopening) from the `schedule_activity` collection.
 */
import { Types, type ClientSession } from "mongoose";
import { SCHEDULE_HISTORY_ACTIONS, USER_ROLES, type ScheduleHistoryAction, type UserRole } from "@/constants";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { ScheduleActivity } from "@/models/ScheduleActivity";
import type {
  ScheduleActivityEntryDTO,
  ScheduleActivityQuery,
  ScheduleActivityRecordInput,
  ScheduleActivityRepository as ScheduleActivityRepositoryContract,
  ScheduleActivityStaff,
} from "@/types/scheduleActivity.types";
import { cairoDateRange } from "@/utils/extraHoursFinancialRecords.utils";

interface ActivityRow {
  _id: Types.ObjectId;
  studentId: string;
  action: ScheduleHistoryAction;
  scheduleVersion?: number | null;
  staffId?: Types.ObjectId | null;
  staffName?: string | null;
  staffEmail?: string | null;
  staffRole?: string | null;
  reopeningReason?: string | null;
  /** Older reopen entries used `reason`. */
  reason?: string | null;
  timestamp?: Date | null;
}

interface StaffRow { _id: Types.ObjectId; fullName: string; email: string; role: string }

const STUDENT_ID_PATTERN = /^\d{1,2}(-\d{0,5})?$/;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class ScheduleActivityRepository implements ScheduleActivityRepositoryContract {
  /** Joins the caller's transaction so the entry exists only if the schedule change commits. */
  async record(input: ScheduleActivityRecordInput, session?: ClientSession): Promise<void> {
    await connectToDatabase();
    await ScheduleActivity.create([{
      studentId: input.studentId,
      scheduleId: new Types.ObjectId(input.scheduleId),
      term: Types.ObjectId.isValid(input.termId) ? new Types.ObjectId(input.termId) : null,
      action: input.action,
      scheduleVersion: input.scheduleVersion,
      previousStatus: input.previousStatus,
      newStatus: input.newStatus,
      staffId: input.staff?.id && Types.ObjectId.isValid(input.staff.id) ? new Types.ObjectId(input.staff.id) : null,
      // Empty values stay null so the reader can fill them from the staff account.
      staffName: input.staff?.fullName || null,
      staffEmail: input.staff?.email?.toLowerCase() || null,
      staffRole: (USER_ROLES as readonly string[]).includes(input.staff?.role ?? "") ? input.staff!.role as UserRole : null,
      reopeningReason: input.action === "reopenSchedule" ? input.reopeningReason?.trim() || null : null,
      timestamp: input.occurredAt,
    }], { session });
  }

  private async filter(query: Omit<ScheduleActivityQuery, "page">): Promise<Record<string, unknown>> {
    const conditions: Record<string, unknown>[] = [
      { action: query.action ? query.action : { $in: [...SCHEDULE_HISTORY_ACTIONS] } },
    ];
    if (query.studentId) conditions.push({ studentId: query.studentId });
    const range = cairoDateRange(query.fromDate, query.toDate);
    if (range) conditions.push({ timestamp: range });

    const search = query.search?.trim();
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      // Older entries only store staffId, so matching staff accounts are included too.
      const db = await getDatabase();
      const staff = await db.collection<StaffRow>("users").find(
        { $or: [{ fullName: pattern }, { email: pattern }], role: { $in: ["advisor", "coordinator", "administrator"] } },
        { projection: { _id: 1 } },
      ).limit(500).toArray();
      const alternatives: Record<string, unknown>[] = [{ staffName: pattern }, { staffEmail: pattern }];
      if (staff.length) alternatives.push({ staffId: { $in: staff.map((row) => row._id) } });
      if (STUDENT_ID_PATTERN.test(search)) alternatives.push({ studentId: new RegExp(`^${escapeRegex(search)}`) });
      conditions.push({ $or: alternatives });
    }
    return conditions.length === 1 ? conditions[0] : { $and: conditions };
  }

  private async toEntries(rows: ActivityRow[]): Promise<ScheduleActivityEntryDTO[]> {
    const missing = [...new Set(rows
      .filter((row) => row.staffId && (!row.staffName || !row.staffEmail || !row.staffRole))
      .map((row) => String(row.staffId)))];
    const staffById = new Map<string, StaffRow>();
    if (missing.length) {
      const db = await getDatabase();
      const staff = await db.collection<StaffRow>("users").find(
        { _id: { $in: missing.map((id) => new Types.ObjectId(id)) } },
        { projection: { fullName: 1, email: 1, role: 1 } },
      ).toArray();
      for (const row of staff) staffById.set(String(row._id), row);
    }
    return rows.map((row) => {
      const account = row.staffId ? staffById.get(String(row.staffId)) : undefined;
      const fullName = row.staffName || account?.fullName;
      const email = row.staffEmail || account?.email;
      const staff: ScheduleActivityStaff | null = fullName || email ? {
        id: row.staffId ? String(row.staffId) : null,
        fullName: fullName ?? "Unknown staff member",
        email: email ?? "",
        role: row.staffRole || account?.role || "",
      } : null;
      return {
        id: String(row._id),
        studentId: row.studentId,
        action: row.action,
        scheduleVersion: typeof row.scheduleVersion === "number" ? row.scheduleVersion : null,
        staff,
        occurredAt: (row.timestamp ?? row._id.getTimestamp()).toISOString(),
        reopeningReason: row.action === "reopenSchedule" ? (row.reopeningReason || row.reason || null) : null,
      };
    });
  }

  async list(query: Omit<ScheduleActivityQuery, "page">, skip: number, limit: number) {
    const db = await getDatabase();
    const collection = db.collection<ActivityRow>("schedule_activity");
    const filter = await this.filter(query);
    const [rows, total] = await Promise.all([
      collection.find(filter).sort({ timestamp: -1, _id: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);
    return { entries: await this.toEntries(rows), total };
  }
}

export const scheduleActivityRepository = new ScheduleActivityRepository();
