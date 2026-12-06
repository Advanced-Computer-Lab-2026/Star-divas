/**
 * File overview: MongoDB repository for Sprint 3 Feature #1 (Smart Auto-Schedule
 * Generator). Handles read queries for solver inputs and atomic transactional
 * seat release/reservation when applying a chosen candidate to a student's draft.
 */
import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import type { ScheduleStatus, SlotType, TermSeason, TimetableDay } from "@/constants";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { Schedule } from "@/models/Schedule";
import { User } from "@/models/User";
import type { RankedPreference } from "@/types/academicHistory.types";
import type { AutoScheduleSummaryDTO, SolverOfferingSlot } from "@/types/autoSchedule.types";
import { mergeSelectedCourses } from "@/utils/selectedCourses";

export class AutoScheduleRepositoryConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleRepositoryConflictError";
  }
}

export class AutoScheduleRepositoryCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleRepositoryCapacityError";
  }
}

export interface AutoScheduleCourseMetadata {
  code: string;
  title: string;
  creditHours: number | null;
  placements: Array<{ major: string; semester: number }>;
}

export interface AutoScheduleOfferingWithSlots {
  courseCode: string;
  isPublished: boolean;
  slots: SolverOfferingSlot[];
}

export interface StudentTermPreferencesRecord {
  termId: string | null;
  ranked: RankedPreference[];
}

export interface CommitAutoApplySlot {
  courseCode: string;
  slotId: string;
  type: SlotType;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  room: string;
}

export interface CommitAutoApplyInput {
  studentId: string;
  termId: string;
  academicYear: string;
  season: TermSeason;
  courseCodes: string[];
  newSlots: CommitAutoApplySlot[];
  appliedByUserId: string;
  candidateRank: number;
  preferenceMatchPercent: number | null;
  satisfiedCount: number;
  applicableCount: number;
}

export interface CommitAutoApplyResult {
  scheduleId: string;
  version: number;
  status: ScheduleStatus;
  totalCreditHours: number;
  selectedCourses: string[];
  assignedSlotsCount: number;
  autoScheduleSummary: AutoScheduleSummaryDTO;
}

export class AutoScheduleRepository {
  async findStudentPreferences(
    studentId: string,
  ): Promise<StudentTermPreferencesRecord> {
    await connectToDatabase();
    const user = await User.findOne({ studentId, role: "advisingStudent" })
      .select("preferences")
      .lean()
      .exec();

    const prefs = user?.preferences;
    return {
      termId: prefs?.term ? prefs.term.toString() : null,
      ranked: Array.isArray(prefs?.ranked) ? (prefs.ranked as RankedPreference[]) : [],
    };
  }

  async findCoursesMetadata(
    courseCodes: string[],
  ): Promise<AutoScheduleCourseMetadata[]> {
    await connectToDatabase();
    if (courseCodes.length === 0) return [];
    const docs = await Course.find({ code: { $in: courseCodes } })
      .select("code title creditHours placements")
      .lean()
      .exec();

    return docs.map((doc) => ({
      code: doc.code,
      title: doc.title,
      creditHours: typeof doc.creditHours === "number" ? doc.creditHours : null,
      placements: Array.isArray(doc.placements)
        ? doc.placements.map((p) => ({ major: p.major, semester: p.semester }))
        : [],
    }));
  }

  async findPublishedOfferingsWithSlots(
    termId: string,
    courseCodes: string[],
  ): Promise<AutoScheduleOfferingWithSlots[]> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId) || courseCodes.length === 0) return [];

    const docs = await CourseOffering.find({
      term: new Types.ObjectId(termId),
      isPublished: true,
      courseCode: { $in: courseCodes },
    })
      .select("courseCode isPublished slots")
      .lean()
      .exec();

    return docs.map((doc) => ({
      courseCode: doc.courseCode,
      isPublished: Boolean(doc.isPublished),
      slots: (doc.slots ?? []).map((slot) => ({
        slotId: slot.slotId,
        type: slot.type as SlotType,
        groupNumber: slot.groupNumber,
        day: slot.day as TimetableDay,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        remainingCapacity:
          typeof slot.remainingCapacity === "number"
            ? slot.remainingCapacity
            : slot.maxCapacity - (slot.assignedCount ?? 0),
      })),
    }));
  }

  /**
   * Atomically replaces the student's draft schedule slots with the chosen
   * auto-generated candidate inside a single MongoDB transaction.
   * Releases seats for removed slots and reserves seats for newly added slots.
   */
  async commitAutoApply(
    input: CommitAutoApplyInput,
  ): Promise<CommitAutoApplyResult> {
    await connectToDatabase();
    const session = await mongoose.startSession();
    const termObjectId = new Types.ObjectId(input.termId);
    const appliedAt = new Date();

    try {
      const result = await session.withTransaction(async () => {
        const existingSchedule = await Schedule.findOne({
          studentId: input.studentId,
          term: termObjectId,
        })
          .session(session)
          .exec();

        if (
          existingSchedule &&
          existingSchedule.status !== "draft" &&
          existingSchedule.status !== "reopened"
        ) {
          throw new AutoScheduleRepositoryConflictError(
            "Only an open draft or reopened schedule can be updated with an auto-generated schedule.",
          );
        }

        const existingAssigned = existingSchedule?.assignedSlots ?? [];
        const existingExtraHoursByCourse = new Map<string, Types.ObjectId>();
        for (const slot of existingAssigned) {
          if (slot.extraHoursRequestId) {
            existingExtraHoursByCourse.set(
              slot.courseCode,
              new Types.ObjectId(slot.extraHoursRequestId.toString()),
            );
          }
        }

        const oldKeys = new Set(
          existingAssigned.map((s) => `${s.courseCode}:${s.slotId}`),
        );
        const newKeys = new Set(
          input.newSlots.map((s) => `${s.courseCode}:${s.slotId}`),
        );

        const toRelease = existingAssigned.filter(
          (s) => !newKeys.has(`${s.courseCode}:${s.slotId}`),
        );
        const toReserve = input.newSlots.filter(
          (s) => !oldKeys.has(`${s.courseCode}:${s.slotId}`),
        );

        // 1. Release seats for previously held slots that are no longer in the candidate
        for (const slot of toRelease) {
          const releaseRes = await CourseOffering.updateOne(
            {
              term: termObjectId,
              courseCode: slot.courseCode,
              slots: {
                $elemMatch: {
                  slotId: slot.slotId,
                  assignedCount: { $gt: 0 },
                },
              },
            },
            {
              $inc: {
                "slots.$[slot].assignedCount": -1,
                "slots.$[slot].remainingCapacity": 1,
              },
            },
            {
              session,
              arrayFilters: [{ "slot.slotId": slot.slotId }],
            },
          ).exec();

          if (releaseRes.modifiedCount !== 1) {
            throw new AutoScheduleRepositoryConflictError(
              `Could not release previously assigned slot '${slot.slotId}' for ${slot.courseCode}.`,
            );
          }
        }

        // 2. Reserve seats for newly added slots (atomic remainingCapacity > 0 guard)
        for (const slot of toReserve) {
          const reserveRes = await CourseOffering.updateOne(
            {
              term: termObjectId,
              courseCode: slot.courseCode,
              isPublished: true,
              slots: {
                $elemMatch: {
                  slotId: slot.slotId,
                  remainingCapacity: { $gt: 0 },
                },
              },
            },
            {
              $inc: {
                "slots.$[slot].assignedCount": 1,
                "slots.$[slot].remainingCapacity": -1,
              },
            },
            {
              session,
              arrayFilters: [{ "slot.slotId": slot.slotId }],
            },
          ).exec();

          if (reserveRes.modifiedCount !== 1) {
            throw new AutoScheduleRepositoryCapacityError(
              `Slot '${slot.slotId}' for ${slot.courseCode} no longer has an available seat. Regenerate candidates and try again.`,
            );
          }
        }

        // 3. Recalculate authoritative credit hours inside transaction
        const uniqueCourseCodes = [...new Set(input.courseCodes)].sort();
        const courseDocs = await Course.find(
          { code: { $in: uniqueCourseCodes } },
          { code: 1, creditHours: 1 },
        )
          .session(session)
          .lean()
          .exec();

        const totalCreditHours = courseDocs.reduce(
          (sum, c) => sum + (typeof c.creditHours === "number" ? c.creditHours : 0),
          0,
        );

        const nextAssignedSlots = input.newSlots.map((slot) => ({
          courseCode: slot.courseCode,
          slotId: slot.slotId,
          extraHoursRequestId: existingExtraHoursByCourse.get(slot.courseCode) ?? null,
          type: slot.type,
          day: slot.day,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room,
        }));

        const nextSummary = {
          appliedAt,
          appliedBy: new Types.ObjectId(input.appliedByUserId),
          candidateRank: input.candidateRank,
          preferenceMatchPercent: input.preferenceMatchPercent,
          satisfiedCount: input.satisfiedCount,
          applicableCount: input.applicableCount,
        };

        const mergedSelected = mergeSelectedCourses(
          existingSchedule?.selectedCourses,
          uniqueCourseCodes,
        );

        const nextVersion = existingSchedule ? existingSchedule.version + 1 : 1;

        const savedSchedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term: termObjectId },
          {
            $set: {
              academicYear: input.academicYear,
              season: input.season,
              studentType: "advisingStudent",
              studyGroup: null,
              status: "draft",
              version: nextVersion,
              totalCreditHours,
              selectedCourses: mergedSelected,
              assignedSlots: nextAssignedSlots,
              validationStatus: { isValid: false, issues: [] },
              autoScheduleSummary: nextSummary,
            },
            $setOnInsert: {
              reopenReason: null,
              hasBachelorProject: false,
              bachelorProjectSeason: null,
            },
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
            runValidators: true,
            session,
          },
        ).exec();

        if (!savedSchedule) {
          throw new Error("Auto-apply failed to persist the draft schedule.");
        }

        // 4. Advance student workflowStatus from notStarted -> draft if needed
        await User.updateOne(
          {
            studentId: input.studentId,
            role: "advisingStudent",
            workflowStatus: "notStarted",
          },
          {
            $set: {
              workflowStatus: "draft",
              workflowUpdatedAt: appliedAt,
            },
          },
          { session },
        ).exec();

        return {
          scheduleId: savedSchedule._id.toString(),
          version: savedSchedule.version,
          status: savedSchedule.status as ScheduleStatus,
          totalCreditHours: savedSchedule.totalCreditHours,
          selectedCourses: uniqueCourseCodes,
          assignedSlotsCount: nextAssignedSlots.length,
          autoScheduleSummary: {
            appliedAt: appliedAt.toISOString(),
            appliedBy: input.appliedByUserId,
            candidateRank: input.candidateRank,
            preferenceMatchPercent: input.preferenceMatchPercent,
            satisfiedCount: input.satisfiedCount,
            applicableCount: input.applicableCount,
          },
        };
      });

      if (!result) {
        throw new Error("Auto-apply transaction returned no result.");
      }
      return result;
    } finally {
      await session.endSession();
    }
  }
}

export const autoScheduleRepository = new AutoScheduleRepository();
