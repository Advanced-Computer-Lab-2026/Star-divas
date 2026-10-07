import { Types } from "mongoose";
import { Schedule } from "@/models/Schedule";
import type { ScheduleReadRepository, ScheduleRecord, ScheduleStudent, ScheduleTerm } from "@/types/schedule.types";

async function database() {
  // Delay connection configuration until an authenticated request needs data.
  const { connectToDatabase } = await import("@/lib/db");
  const connection = await connectToDatabase();
  if (!connection.connection.db) throw new Error("Database connection unavailable");
  return connection.connection.db;
}

/** Read-only projections until colleagues provide the user/course/term models. */
export class ScheduleRepository implements ScheduleReadRepository {
  async findStudent(studentId: string): Promise<ScheduleStudent | null> {
    const db = await database();
    const user = await db.collection<ScheduleStudent>("users").findOne(
      { studentId, role: { $in: ["normalStudent", "advisingStudent"] } },
      { projection: { _id: 0, studentId: 1, fullName: 1, role: 1 } },
    );
    return user ? { studentId: user.studentId, fullName: user.fullName, role: user.role } : null;
  }

  async findTerm(termId: string): Promise<ScheduleTerm | null> {
    const db = await database();
    const term = await db.collection<Omit<ScheduleTerm, "id">>("terms").findOne(
      { _id: new Types.ObjectId(termId) },
      { projection: { academicYear: 1, season: 1 } },
    );
    return term ? { id: term._id.toString(), academicYear: term.academicYear, season: term.season } : null;
  }

  async findCurrentTerms(universityDate: string): Promise<ScheduleTerm[]> {
    const db = await database();
    const start = new Date(`${universityDate}T00:00:00.000Z`);
    const end = new Date(`${universityDate}T23:59:59.999Z`);
    // Accept documented date-only strings and future Mongoose Date fields.
    const terms = await db.collection<Omit<ScheduleTerm, "id">>("terms").find({
      $or: [
        { termStart: { $lte: universityDate }, termEnd: { $gte: universityDate } },
        { termStart: { $lte: end }, termEnd: { $gte: start } },
      ],
    }, { projection: { academicYear: 1, season: 1 } }).limit(2).toArray();
    return terms.map((term) => ({ id: term._id.toString(), academicYear: term.academicYear, season: term.season }));
  }

  async findSchedule(studentId: string, termId: string): Promise<ScheduleRecord | null> {
    await database();
    const schedule = await Schedule.findOne({ studentId, term: new Types.ObjectId(termId) }).lean().exec();
    if (!schedule) return null;
    return {
      id: schedule._id.toString(), studentId: schedule.studentId, term: schedule.term.toString(),
      academicYear: schedule.academicYear, season: schedule.season ?? undefined,
      studentType: schedule.studentType, studyGroup: schedule.studyGroup ?? null,
      status: schedule.status, version: schedule.version,
      validationStatus: {
        isValid: schedule.validationStatus?.isValid === true,
        issues: schedule.validationStatus?.issues ?? [],
      },
      assignedSlots: schedule.assignedSlots.map((slot) => ({
        courseCode: slot.courseCode, slotId: slot.slotId, type: slot.type, day: slot.day,
        startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
      })),
    };
  }

  async findCourseNames(courseCodes: string[]): Promise<Map<string, string>> {
    if (!courseCodes.length) return new Map();
    const db = await database();
    const courses = await db.collection<{ code: string; title: string }>("courses").find(
      { code: { $in: courseCodes } }, { projection: { _id: 0, code: 1, title: 1 } },
    ).toArray();
    return new Map(courses.map((course) => [course.code, course.title]));
  }
}

export const scheduleRepository = new ScheduleRepository();
