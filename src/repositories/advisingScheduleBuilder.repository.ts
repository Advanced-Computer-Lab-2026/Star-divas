import { selectedCourseCodes, mergeSelectedCourses } from "@/utils/selectedCourses";
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { Schedule, type ScheduleDocument } from "@/models/Schedule";
import { Term, type ITermDocument } from "@/models/Term";
import { User, type IUserDocument } from "@/models/User";
import type { TermSeason } from "@/constants";

export class AdvisingScheduleBuilderRepositoryError extends Error {}

export class AdvisingScheduleBuilderRepository {
  async findStudent(studentId: string): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOne({ studentId, role: "advisingStudent" }).exec();
  }

  async findTerm(termId: string): Promise<ITermDocument | null> {
    await connectToDatabase();
    return Types.ObjectId.isValid(termId) ? Term.findById(termId).exec() : null;
  }

  async findSchedule(studentId: string, termId: string): Promise<ScheduleDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return Schedule.findOne({ studentId, term: new Types.ObjectId(termId) }).exec();
  }

  async findCourses(courseCodes: string[]) {
    await connectToDatabase();
    if (courseCodes.length === 0) return [];
    return Course.find({ code: { $in: courseCodes } })
      .select("code title creditHours prerequisites placements offeringSeasons")
      .lean()
      .exec();
  }

  async findPublishedOfferings(termId: string) {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return [];
    return CourseOffering.find({ term: new Types.ObjectId(termId), isPublished: true })
      .select("courseCode eligibleCohorts")
      .lean()
      .exec();
  }

  async findApprovedRemovalCodes(studentId: string, termId: string): Promise<string[]> {
    await connectToDatabase();
    const term = new Types.ObjectId(termId);
    const requests = await mongoose.connection.collection<{ courseCode: string }>(
      "mandatory_course_removal_requests",
    ).find(
      { studentId, term: { $in: [term, termId] }, status: "approved" },
      { projection: { courseCode: 1 } },
    ).toArray();
    return requests.map((request) => request.courseCode);
  }

  async findAppliedExtraHours(studentId: string, termId: string): Promise<number> {
    await connectToDatabase();
    const term = new Types.ObjectId(termId);
    const requests = await mongoose.connection.collection<{ requestedHours: number }>(
      "extra_hours_requests",
    ).find(
      {
        studentId,
        term: { $in: [term, termId] },
        coordinatorDecision: "approved",
        settlementStatus: { $in: ["paid", "deferredToNextInstallment"] },
      },
      { projection: { requestedHours: 1 } },
    ).toArray();
    return requests.reduce((sum, request) => sum + request.requestedHours, 0);
  }

  async ensureDraft(input: {
    studentId: string;
    termId: string;
    academicYear: string;
    season: TermSeason;
  }): Promise<ScheduleDocument> {
    await connectToDatabase();
    const session = await mongoose.startSession();
    try {
      const schedule = await session.withTransaction(async () => {
        const term = new Types.ObjectId(input.termId);
        const existing = await Schedule.findOne({ studentId: input.studentId, term }).session(session).exec();
        if (existing) return existing;

        const [created] = await Schedule.create([{
          studentId: input.studentId,
          term,
          academicYear: input.academicYear,
          season: input.season,
          studentType: "advisingStudent",
          studyGroup: null,
          status: "draft",
          totalCreditHours: 0,
          selectedCourses: [],
          assignedSlots: [],
          validationStatus: { isValid: false, issues: [] },
        }], { session });
        await User.updateOne(
          { studentId: input.studentId, role: "advisingStudent", workflowStatus: "notStarted" },
          { $set: { workflowStatus: "draft", workflowUpdatedAt: new Date() } },
          { session },
        ).exec();
        return created;
      });
      if (!schedule) throw new Error("Draft schedule creation returned no schedule.");
      return schedule;
    } finally {
      await session.endSession();
    }
  }

  async addCourse(input: {
    studentId: string;
    termId: string;
    courseCode: string;
    maxTotalHours: number;
  }): Promise<ScheduleDocument> {
    await connectToDatabase();
    const session = await mongoose.startSession();
    try {
      const schedule = await session.withTransaction(async () => {
        const term = new Types.ObjectId(input.termId);
        const current = await Schedule.findOne({ studentId: input.studentId, term }).session(session).exec();
        if (!current) throw new AdvisingScheduleBuilderRepositoryError("Create the draft schedule before adding courses.");
        if (current.status !== "draft" && current.status !== "reopened") {
          throw new AdvisingScheduleBuilderRepositoryError("Only a draft schedule can be changed.");
        }
        const selected = new Set([
          ...selectedCourseCodes(current.selectedCourses),
          ...current.assignedSlots.map((slot) => slot.courseCode),
        ]);
        if (selected.has(input.courseCode)) {
          throw new AdvisingScheduleBuilderRepositoryError("This course is already selected.");
        }
        const courseCodes = [...selected, input.courseCode];
        const courses = await Course.find({ code: { $in: courseCodes } }, { code: 1, creditHours: 1 })
          .session(session).lean().exec();
        const creditHours = courses.reduce((sum, course) => sum + (course.creditHours ?? 0), 0);
        if (creditHours > input.maxTotalHours) {
          throw new AdvisingScheduleBuilderRepositoryError("The course would exceed the available credit-hour limit.");
        }
        if (courses.length !== courseCodes.length) {
          throw new AdvisingScheduleBuilderRepositoryError("Catalogue data is missing for a selected course.");
        }
        current.selectedCourses = mergeSelectedCourses(current.selectedCourses, courseCodes);
        current.totalCreditHours = creditHours;
        current.status = "draft";
        current.validationStatus = { isValid: false, issues: [] };
        current.version += 1;
        await current.save({ session });
        await User.updateOne(
          { studentId: input.studentId, role: "advisingStudent" },
          { $set: { workflowStatus: "draft", workflowUpdatedAt: new Date() } },
          { session },
        ).exec();
        return current;
      });
      if (!schedule) throw new Error("Course selection did not update the draft schedule.");
      return schedule;
    } finally {
      await session.endSession();
    }
  }

  async removeCourse(input: {
    studentId: string;
    termId: string;
    courseCode: string;
  }): Promise<ScheduleDocument> {
    await connectToDatabase();
    const session = await mongoose.startSession();
    try {
      const schedule = await session.withTransaction(async () => {
        const term = new Types.ObjectId(input.termId);
        const current = await Schedule.findOne({ studentId: input.studentId, term }).session(session).exec();
        if (!current) throw new AdvisingScheduleBuilderRepositoryError("Draft schedule not found.");
        if (current.status !== "draft" && current.status !== "reopened") {
          throw new AdvisingScheduleBuilderRepositoryError("Only a draft schedule can be changed.");
        }
        const assigned = current.assignedSlots.filter((slot) => slot.courseCode === input.courseCode);
        const selected = new Set([
          ...selectedCourseCodes(current.selectedCourses),
          ...current.assignedSlots.map((slot) => slot.courseCode),
        ]);
        if (!selected.has(input.courseCode)) {
          throw new AdvisingScheduleBuilderRepositoryError("This course is not selected in the draft.");
        }

        for (const slot of assigned) {
          const result = await CourseOffering.updateOne(
            {
              term,
              courseCode: input.courseCode,
              slots: { $elemMatch: { slotId: slot.slotId, assignedCount: { $gt: 0 } } },
            },
            { $inc: { "slots.$[slot].assignedCount": -1, "slots.$[slot].remainingCapacity": 1 } },
            { session, arrayFilters: [{ "slot.slotId": slot.slotId }] },
          ).exec();
          if (result.modifiedCount !== 1) {
            throw new AdvisingScheduleBuilderRepositoryError(
              `The seat for ${input.courseCode} (${slot.slotId}) could not be released because its capacity data is inconsistent.`,
            );
          }
        }

        const remainingSlots = current.assignedSlots.filter((slot) => slot.courseCode !== input.courseCode);
        const courseCodes = [...new Set([
          ...selectedCourseCodes(current.selectedCourses).filter((code) => code !== input.courseCode),
          ...remainingSlots.map((slot) => slot.courseCode),
        ])];
        const courses = await Course.find({ code: { $in: courseCodes } }, { code: 1, creditHours: 1 })
          .session(session).lean().exec();
        if (courses.length !== courseCodes.length) {
          throw new AdvisingScheduleBuilderRepositoryError("Catalogue data is missing for a selected course.");
        }
        current.selectedCourses = mergeSelectedCourses(current.selectedCourses, courseCodes);
        current.set("assignedSlots", remainingSlots);
        current.totalCreditHours = courses.reduce((sum, course) => sum + (course.creditHours ?? 0), 0);
        current.status = "draft";
        current.validationStatus = { isValid: false, issues: [] };
        current.version += 1;
        await current.save({ session });
        await User.updateOne(
          { studentId: input.studentId, role: "advisingStudent" },
          { $set: { workflowStatus: "draft", workflowUpdatedAt: new Date() } },
          { session },
        ).exec();
        return current;
      });
      if (!schedule) throw new Error("Course removal did not update the draft schedule.");
      return schedule;
    } finally {
      await session.endSession();
    }
  }

  async saveDraft(input: { studentId: string; termId: string }): Promise<ScheduleDocument> {
    await connectToDatabase();
    const session = await mongoose.startSession();
    try {
      const schedule = await session.withTransaction(async () => {
        const current = await Schedule.findOne({
          studentId: input.studentId,
          term: new Types.ObjectId(input.termId),
        }).session(session).exec();
        if (!current) throw new AdvisingScheduleBuilderRepositoryError("Draft schedule not found.");
        if (current.status !== "draft" && current.status !== "reopened") {
          throw new AdvisingScheduleBuilderRepositoryError("Only an incomplete draft can be saved.");
        }
        const courseCodes = [...new Set([
          ...selectedCourseCodes(current.selectedCourses),
          ...current.assignedSlots.map((slot) => slot.courseCode),
        ])];
        const courses = await Course.find({ code: { $in: courseCodes } }, { code: 1, creditHours: 1 })
          .session(session).lean().exec();
        if (courses.length !== courseCodes.length) {
          throw new AdvisingScheduleBuilderRepositoryError("Catalogue data is missing for a selected course.");
        }
        current.selectedCourses = mergeSelectedCourses(current.selectedCourses, courseCodes);
        current.totalCreditHours = courses.reduce((sum, course) => sum + (course.creditHours ?? 0), 0);
        current.status = "draft";
        current.validationStatus = { isValid: false, issues: [] };
        current.version += 1;
        await current.save({ session });
        await User.updateOne(
          { studentId: input.studentId, role: "advisingStudent" },
          { $set: { workflowStatus: "draft", workflowUpdatedAt: new Date() } },
          { session },
        ).exec();
        return current;
      });
      if (!schedule) throw new Error("Draft schedule could not be saved.");
      return schedule;
    } finally {
      await session.endSession();
    }
  }
}

export const advisingScheduleBuilderRepository = new AdvisingScheduleBuilderRepository();
