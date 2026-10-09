import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User, type IUserDocument } from "@/models/User";
import { ScheduleTemplate, type IScheduleTemplateDocument } from "@/models/ScheduleTemplate";
import { Schedule, type ScheduleDocument } from "@/models/Schedule";
import { CourseOffering, type ICourseOfferingDocument } from "@/models/CourseOffering";
import { Course } from "@/models/Course";

export class SlotReservationConflictError extends Error {}

interface CommitScheduleAssignmentInput {
  studentId: string;
  termId: string;
  studyGroup: number;
  academicYear: string;
  season?: string;
  totalCreditHours: number;
  assignedSlots: Array<{
    courseCode: string;
    slotId: string;
    type: string;
    day: string;
    startTime: string;
    endTime: string;
    room: string;
  }>;
}

export class ScheduleAssignmentRepository {
  async findStudentByStudentId(studentId: string): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOne({ studentId }).exec();
  }

  async findTemplateById(templateId: string): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(templateId)) return null;
    return ScheduleTemplate.findById(templateId).exec();
  }

  async findTemplateByGroup(
    termId: string,
    major: string,
    semester: number,
    studyGroup: number
  ): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return (await ScheduleTemplate.findOne({
      term: new Types.ObjectId(termId),
      major: major as "CS" | "DMET",
      semester,
      studyGroup,
    }).exec()) as unknown as IScheduleTemplateDocument | null;
  }

  async findExistingSchedule(
    studentId: string,
    termId: string
  ): Promise<ScheduleDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return Schedule.findOne({
      studentId,
      term: new Types.ObjectId(termId),
    }).exec();
  }

  async findCourseOfferingsForSlots(
    termId: string,
    courseCodes: string[]
  ): Promise<ICourseOfferingDocument[]> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return [];
    return CourseOffering.find({
      term: new Types.ObjectId(termId),
      courseCode: { $in: courseCodes },
    }).exec();
  }

  async findCoursesByCodes(courseCodes: string[]): Promise<Array<{ code: string; creditHours: number | null }>> {
    await connectToDatabase();
    return Course.find(
      { code: { $in: courseCodes } },
      { code: 1, creditHours: 1 }
    ).lean().exec();
  }

  /** Atomically moves capacities, persists the processed schedule, and updates the student's group. */
  async commitAssignment(input: CommitScheduleAssignmentInput): Promise<ScheduleDocument> {
    const connection = await connectToDatabase();
    const session = await connection.startSession();
    const term = new Types.ObjectId(input.termId);
    try {
      const committed = await session.withTransaction(async () => {
        const existing = await Schedule.findOne({ studentId: input.studentId, term }).session(session).exec();
        const slotKey = (slot: { courseCode: string; slotId: string }) =>
          `${slot.courseCode}\u0000${slot.slotId}`;
        const existingKeys = new Set((existing?.assignedSlots ?? []).map(slotKey));
        const nextKeys = new Set(input.assignedSlots.map(slotKey));

        for (const slot of existing?.assignedSlots ?? []) {
          if (!nextKeys.has(slotKey(slot))) {
            const result = await CourseOffering.updateOne(
              { term, courseCode: slot.courseCode, slots: { $elemMatch: { slotId: slot.slotId, assignedCount: { $gt: 0 } } } },
              { $inc: { "slots.$[slot].assignedCount": -1, "slots.$[slot].remainingCapacity": 1 } },
              { session, arrayFilters: [{ "slot.slotId": slot.slotId }] },
            ).exec();
            if (result.modifiedCount !== 1) {
              throw new SlotReservationConflictError(
                `Existing slot '${slot.slotId}' could not be released because its capacity data is inconsistent.`,
              );
            }
          }
        }

        for (const slot of input.assignedSlots) {
          if (!existingKeys.has(slotKey(slot))) {
            const result = await CourseOffering.updateOne(
              {
                term,
                courseCode: slot.courseCode,
                slots: { $elemMatch: { slotId: slot.slotId } },
                $expr: {
                  $anyElementTrue: {
                    $map: {
                      input: "$slots",
                      as: "candidate",
                      in: {
                        $and: [
                          { $eq: ["$$candidate.slotId", slot.slotId] },
                          { $lt: [{ $ifNull: ["$$candidate.assignedCount", 0] }, "$$candidate.maxCapacity"] },
                        ],
                      },
                    },
                  },
                },
              },
              { $inc: { "slots.$[slot].assignedCount": 1, "slots.$[slot].remainingCapacity": -1 } },
              { session, arrayFilters: [{ "slot.slotId": slot.slotId }] },
            ).exec();
            if (result.modifiedCount !== 1) {
              throw new SlotReservationConflictError(`Slot '${slot.slotId}' no longer has an available seat.`);
            }
          }
        }

        const schedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term },
          { $set: {
            academicYear: input.academicYear,
            season: input.season,
            studentType: "normalStudent",
            studyGroup: input.studyGroup,
            status: "processed",
            totalCreditHours: input.totalCreditHours,
            hasBachelorProject: false,
            validationStatus: { isValid: true, issues: [] },
            assignedSlots: input.assignedSlots,
          }, $inc: { version: 1 } },
          { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true, session },
        ).exec();
        if (!schedule) throw new Error("Schedule assignment returned no schedule.");

        const student = await User.updateOne(
          { studentId: input.studentId, role: "normalStudent" },
          { $set: { studyGroup: input.studyGroup, workflowStatus: "scheduleAssigned", workflowUpdatedAt: new Date() } },
          { session },
        ).exec();
        if (student.matchedCount !== 1) throw new Error("Schedule assignment student disappeared during the transaction.");
        return schedule;
      });
      if (!committed) throw new Error("Schedule assignment transaction did not commit.");
      return committed;
    } finally {
      await session.endSession();
    }
  }
}

export const scheduleAssignmentRepository = new ScheduleAssignmentRepository();
