import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User, type IUserDocument } from "@/models/User";
import { ScheduleTemplate, type IScheduleTemplateDocument } from "@/models/ScheduleTemplate";
import { Schedule, type ScheduleDocument } from "@/models/Schedule";
import { CourseOffering, type ICourseOfferingDocument } from "@/models/CourseOffering";
import { Course } from "@/models/Course";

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

  async incrementSlotAssignedCounts(
    termId: string,
    slots: Array<{ courseCode: string; slotId: string }>
  ): Promise<void> {
    await connectToDatabase();
    const termObjId = new Types.ObjectId(termId);
    for (const slot of slots) {
      const offering = await CourseOffering.findOne({
        term: termObjId,
        courseCode: slot.courseCode,
      });
      if (offering) {
        const targetSlot = offering.slots?.find((s) => s.slotId === slot.slotId);
        if (targetSlot) {
          targetSlot.assignedCount = (targetSlot.assignedCount || 0) + 1;
          targetSlot.remainingCapacity = targetSlot.maxCapacity - targetSlot.assignedCount;
          await offering.save();
        }
      }
    }
  }

  async decrementSlotAssignedCounts(
    termId: string,
    slots: Array<{ courseCode: string; slotId: string }>
  ): Promise<void> {
    await connectToDatabase();
    const termObjId = new Types.ObjectId(termId);
    for (const slot of slots) {
      const offering = await CourseOffering.findOne({
        term: termObjId,
        courseCode: slot.courseCode,
      });
      if (offering) {
        const targetSlot = offering.slots?.find((s) => s.slotId === slot.slotId);
        if (targetSlot) {
          targetSlot.assignedCount = Math.max(0, (targetSlot.assignedCount || 0) - 1);
          targetSlot.remainingCapacity = targetSlot.maxCapacity - targetSlot.assignedCount;
          await offering.save();
        }
      }
    }
  }

  async upsertStudentSchedule(scheduleData: {
    studentId: string;
    term: Types.ObjectId;
    academicYear: string;
    season?: string;
    studentType: "normalStudent";
    studyGroup: number;
    status: "processed";
    version: number;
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
  }): Promise<ScheduleDocument> {
    await connectToDatabase();
    return (await Schedule.findOneAndUpdate(
      { studentId: scheduleData.studentId, term: scheduleData.term },
      {
        $set: {
          academicYear: scheduleData.academicYear,
          season: scheduleData.season,
          studentType: scheduleData.studentType,
          studyGroup: scheduleData.studyGroup,
          status: scheduleData.status,
          version: scheduleData.version,
          totalCreditHours: scheduleData.totalCreditHours,
          hasBachelorProject: false,
          validationStatus: { isValid: true, issues: [] },
          assignedSlots: scheduleData.assignedSlots,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).exec()) as ScheduleDocument;
  }

  async updateStudentUserGroup(
    studentId: string,
    studyGroup: number
  ): Promise<void> {
    await connectToDatabase();
    await User.updateOne(
      { studentId },
      {
        $set: {
          studyGroup,
          workflowStatus: "scheduleAssigned",
          workflowUpdatedAt: new Date(),
        },
      }
    ).exec();
  }
}

export const scheduleAssignmentRepository = new ScheduleAssignmentRepository();
