/**
 * File overview: Provides the read-only database operations needed to assemble
 * a student's schedule, registered courses, term, and catalogue information.
 */
import "server-only";
import { Types } from "mongoose";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { Schedule } from "@/models/Schedule";
import { ScheduleTemplate } from "@/models/ScheduleTemplate";
import { CourseOffering } from "@/models/CourseOffering";
import type { IScheduleSlot } from "@/types/slot.types";
import type {
  ScheduleCourse,
  ScheduleOfferingRecord,
  ScheduleReadRepository,
  ScheduleRecord,
  ScheduleStudent,
  ScheduleTemplateRecord,
  ScheduleTerm,
} from "@/types/schedule.types";

function deadlineDate(value: unknown): string | undefined {
  if (!(typeof value === "string" || value instanceof Date)) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : undefined;
}
function termDto(term: Omit<ScheduleTerm, "id"> & { _id: Types.ObjectId }): ScheduleTerm {
  return { id: String(term._id), academicYear: term.academicYear, season: term.season,
    swapDeadline: deadlineDate(term.swapDeadline), advisingDeadline: deadlineDate(term.advisingDeadline) };
}

/** Read-only projections until colleagues provide the user/course/term models. */
export class ScheduleRepository implements ScheduleReadRepository {
  async findStudent(studentId: string): Promise<ScheduleStudent | null> {
    const db = await getDatabase();
    const user = await db.collection<ScheduleStudent>("users").findOne(
      { studentId, role: { $in: ["normalStudent", "advisingStudent"] } },
      { projection: { _id: 0, studentId: 1, fullName: 1, role: 1 } },
    );
    return user ? { studentId: user.studentId, fullName: user.fullName, role: user.role } : null;
  }

  async findTerm(termId: string): Promise<ScheduleTerm | null> {
    const db = await getDatabase();
    const term = await db.collection<Omit<ScheduleTerm, "id">>("terms").findOne(
      { _id: new Types.ObjectId(termId) },
      { projection: { academicYear: 1, season: 1, swapDeadline: 1, advisingDeadline: 1 } },
    );
    return term ? termDto(term) : null;
  }

  async findCurrentTerms(universityDate: string): Promise<ScheduleTerm[]> {
    const db = await getDatabase();
    const start = new Date(`${universityDate}T00:00:00.000Z`);
    const end = new Date(`${universityDate}T23:59:59.999Z`);
    // Accept documented date-only strings and future Mongoose Date fields.
    const terms = await db.collection<Omit<ScheduleTerm, "id">>("terms").find({
      $or: [
        { termStart: { $lte: universityDate }, termEnd: { $gte: universityDate } },
        { termStart: { $lte: end }, termEnd: { $gte: start } },
      ],
    }, { projection: { academicYear: 1, season: 1, swapDeadline: 1, advisingDeadline: 1 } })
      .sort({ termStart: -1, academicYear: -1, season: 1 })
      .toArray();
    return terms.map(termDto);
  }

  async findSchedule(studentId: string, termId: string): Promise<ScheduleRecord | null> {
    await connectToDatabase();
    const schedule = await Schedule.findOne({ studentId, term: new Types.ObjectId(termId) }).lean().exec();
    if (!schedule) return null;
    return {
      id: schedule._id.toString(), studentId: schedule.studentId, term: schedule.term.toString(),
      academicYear: schedule.academicYear, season: schedule.season ?? undefined,
      studentType: schedule.studentType, studyGroup: schedule.studyGroup ?? null,
      status: schedule.status, version: schedule.version,
      totalCreditHours: schedule.totalCreditHours,
      validationStatus: {
        isValid: schedule.validationStatus?.isValid === true,
        issues: schedule.validationStatus?.issues ?? [],
      },
      selectedCourses: schedule.selectedCourses ?? [],
      assignedSlots: schedule.assignedSlots.map((slot) => ({
        courseCode: slot.courseCode, slotId: slot.slotId,
        type: (slot.type ? slot.type.toLowerCase() : slot.type) as IScheduleSlot["type"],
        day: slot.day,
        startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
      })),
    };
  }

  async findCourses(courseCodes: string[]): Promise<Map<string, ScheduleCourse>> {
    if (!courseCodes.length) return new Map();
    const db = await getDatabase();
    const courses = await db.collection<ScheduleCourse>("courses").find(
      { code: { $in: courseCodes } },
      { projection: { _id: 0, code: 1, title: 1, creditHours: 1 } },
    ).toArray();
    return new Map(courses.map((course) => [course.code, {
      code: course.code,
      title: course.title,
      creditHours: typeof course.creditHours === "number" ? course.creditHours : null,
    }]));
  }

  async findPublishedOfferings(
    termId: string,
    courseCodes: string[],
  ): Promise<ScheduleOfferingRecord[]> {
    if (!courseCodes.length) return [];
    await connectToDatabase();
    const offerings = await CourseOffering.find({
      term: new Types.ObjectId(termId),
      courseCode: { $in: courseCodes },
      isPublished: true,
    }, { courseCode: 1, slots: 1 }).lean().exec();
    return offerings.map((offering) => ({
      courseCode: offering.courseCode,
      slots: offering.slots.map((slot) => ({
        courseCode: offering.courseCode,
        slotId: slot.slotId,
        type: slot.type.toLowerCase() as IScheduleSlot["type"],
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
      })),
    }));
  }

  async findPublishedTemplates(termId: string): Promise<ScheduleTemplateRecord[]> {
    await connectToDatabase();
    const templates = await ScheduleTemplate.find({
      term: new Types.ObjectId(termId),
      isPublished: true,
    }).sort({ studyGroup: 1, major: 1, semester: 1 }).lean().exec();

    return templates.map((template) => ({
      id: template._id.toString(),
      academicYear: template.academicYear,
      term: template.term.toString(),
      season: template.season ?? undefined,
      faculty: template.faculty,
      major: template.major,
      semester: template.semester,
      studyGroup: template.studyGroup,
      isPublished: template.isPublished,
      slots: template.slots.map((slot) => ({
        courseCode: slot.courseCode,
        slotId: slot.slotId,
        type: slot.type.toLowerCase() as IScheduleSlot["type"],
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
      })),
    }));
  }
}

export const scheduleRepository = new ScheduleRepository();
