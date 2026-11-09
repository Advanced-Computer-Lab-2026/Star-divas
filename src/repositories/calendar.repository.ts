/**
 * File overview: Database operations for requirement 116 calendar connections
 * and the read-only schedule data that becomes calendar events.
 */
import "server-only";
import { Types } from "mongoose";
import type { CalendarProvider } from "@/constants";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { CalendarConnection } from "@/models/CalendarConnection";
import { CourseOffering } from "@/models/CourseOffering";
import { scheduleRepository } from "@/repositories/schedule.repository";
import type {
  CalendarConnectionRecord,
  CalendarRepository as CalendarRepositoryContract,
  CalendarSyncSource,
  CalendarSyncTerm,
  CalendarTermChoice,
} from "@/types/calendar.types";

interface TermRow {
  _id: Types.ObjectId;
  academicYear: string;
  season: string;
  teachingStart: Date | string;
  teachingEnd: Date | string;
}

const termProjection = { academicYear: 1, season: 1, teachingStart: 1, teachingEnd: 1 };

/** Terms are stored as UTC midnight of their university date. */
function dateOnly(value: Date | string): string | null {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function termLabel(term: Pick<TermRow, "season" | "academicYear">): string {
  return `${term.season} ${term.academicYear}`;
}

function toSyncTerm(term: TermRow): CalendarSyncTerm | null {
  const teachingStart = dateOnly(term.teachingStart);
  const teachingEnd = dateOnly(term.teachingEnd);
  if (!teachingStart || !teachingEnd) return null;
  return { id: String(term._id), academicYear: term.academicYear, season: term.season, teachingStart, teachingEnd };
}

export class CalendarRepository implements CalendarRepositoryContract {
  async findConnection(userId: string, provider: CalendarProvider): Promise<CalendarConnectionRecord | null> {
    await connectToDatabase();
    const row = await CalendarConnection.findOne({ userId: new Types.ObjectId(userId), provider }).lean().exec();
    if (!row) return null;
    return {
      userId: String(row.userId),
      provider: row.provider as CalendarProvider,
      encryptedRefreshToken: row.encryptedRefreshToken,
      syncedEventIds: row.syncedEventIds ?? [],
      syncedTermId: row.syncedTermId ? String(row.syncedTermId) : null,
      syncedScheduleVersion: row.syncedScheduleVersion ?? null,
      lastSyncedAt: row.lastSyncedAt ?? null,
      connectedAt: row.connectedAt,
    };
  }

  /** Reconnecting replaces the token but keeps the event IDs so a later sync can remove them. */
  async saveConnection(userId: string, provider: CalendarProvider, encryptedRefreshToken: string, connectedAt: Date) {
    await connectToDatabase();
    await CalendarConnection.updateOne(
      { userId: new Types.ObjectId(userId), provider },
      { $set: { encryptedRefreshToken, connectedAt }, $setOnInsert: { syncedEventIds: [] } },
      { upsert: true, runValidators: true },
    ).exec();
  }

  async recordSync(userId: string, provider: CalendarProvider, sync: {
    eventIds: string[]; termId: string; scheduleVersion: number; syncedAt: Date;
  }) {
    await connectToDatabase();
    await CalendarConnection.updateOne(
      { userId: new Types.ObjectId(userId), provider },
      { $set: {
        syncedEventIds: sync.eventIds,
        syncedTermId: new Types.ObjectId(sync.termId),
        syncedScheduleVersion: sync.scheduleVersion,
        lastSyncedAt: sync.syncedAt,
      } },
      { runValidators: true },
    ).exec();
  }

  async setSyncedEventIds(userId: string, provider: CalendarProvider, eventIds: string[]) {
    await connectToDatabase();
    await CalendarConnection.updateOne(
      { userId: new Types.ObjectId(userId), provider },
      { $set: { syncedEventIds: eventIds } },
    ).exec();
  }

  async deleteConnection(userId: string, provider: CalendarProvider) {
    await connectToDatabase();
    await CalendarConnection.deleteOne({ userId: new Types.ObjectId(userId), provider }).exec();
  }

  async findSyncSource(
    studentId: string,
    termId: string | null,
    universityDate: string,
  ): Promise<CalendarSyncSource | CalendarTermChoice> {
    const db = await getDatabase();
    const terms = db.collection<TermRow>("terms");
    let termRow: TermRow | null;
    if (termId) {
      termRow = await terms.findOne({ _id: new Types.ObjectId(termId) }, { projection: termProjection });
    } else {
      const start = new Date(`${universityDate}T00:00:00.000Z`);
      const end = new Date(`${universityDate}T23:59:59.999Z`);
      const current = await terms.find(
        { termStart: { $lte: end }, termEnd: { $gte: start } },
        { projection: termProjection },
      ).sort({ termStart: -1 }).toArray();
      if (current.length !== 1) {
        return { kind: "termChoice", terms: current.map((term) => ({ id: String(term._id), label: termLabel(term) })) };
      }
      termRow = current[0];
    }
    const term = termRow ? toSyncTerm(termRow) : null;
    if (!term) return { kind: "termChoice", terms: [] };

    const schedule = await scheduleRepository.findSchedule(studentId, term.id);
    if (!schedule) return { term, schedule: null, courseTitles: new Map(), instructors: new Map() };

    const codes = [...new Set(schedule.assignedSlots.map((slot) => slot.courseCode))];
    await connectToDatabase();
    const [courses, offerings] = await Promise.all([
      scheduleRepository.findCourses(codes),
      CourseOffering.find(
        { term: new Types.ObjectId(term.id), courseCode: { $in: codes }, isPublished: true },
        { courseCode: 1, instructors: 1 },
      ).lean().exec(),
    ]);
    return {
      term,
      schedule: { status: schedule.status, version: schedule.version, slots: schedule.assignedSlots },
      courseTitles: new Map([...courses.values()].map((course) => [course.code, course.title])),
      instructors: new Map(offerings.map((offering) => [offering.courseCode, offering.instructors ?? []])),
    };
  }
}

export const calendarRepository = new CalendarRepository();
