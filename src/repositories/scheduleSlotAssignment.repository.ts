import { selectedCourseCodes, mergeSelectedCourses } from "@/utils/selectedCourses";
/**
 * File overview: Database repository for advising student schedule slot assignments.
 * Handles atomic capacity updates and schedule persistence using MongoDB transactions.
 */

import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User, type IUserDocument } from "@/models/User";
import { Term, type ITermDocument } from "@/models/Term";
import { Course, type ICourseDocument } from "@/models/Course";
import { CourseOffering, type ICourseOfferingDocument } from "@/models/CourseOffering";
import { Schedule, type ScheduleDocument } from "@/models/Schedule";
import type { ScheduleStatus } from "@/constants";
import { scheduleActivityRepository } from "@/repositories/scheduleActivity.repository";
import type { ScheduleActivityStaff } from "@/types/scheduleActivity.types";
import type {
  AssignedSlotDTO,
  MarkReadyForReviewResult,
  ProcessScheduleResult,
  ReopenScheduleResult,
} from "@/types/scheduleSlot.types";

export class SlotReservationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotReservationConflictError";
  }
}

export interface CommitAssignSlotsInput {
  studentId: string;
  termId: string;
  academicYear: string;
  season?: string;
  courseCode: string;
  courseCreditHours: number;
  newSlots: AssignedSlotDTO[];
}

export class ScheduleSlotAssignmentRepository {
  async findStudent(studentId: string): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOne({ studentId }).exec();
  }

  async findTerm(termId: string): Promise<ITermDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return Term.findById(termId).exec();
  }

  async findCourseOffering(
    termId: string,
    courseCode: string
  ): Promise<ICourseOfferingDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return CourseOffering.findOne({
      term: new Types.ObjectId(termId),
      courseCode,
    }).exec();
  }

  async findCourse(courseCode: string): Promise<ICourseDocument | null> {
    await connectToDatabase();
    return Course.findOne({ code: courseCode }).exec();
  }

  async findSchedule(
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

  async findCoursesByCodes(
    courseCodes: string[]
  ): Promise<Array<{ code: string; creditHours: number | null }>> {
    await connectToDatabase();
    return Course.find(
      { code: { $in: courseCodes } },
      { code: 1, creditHours: 1 }
    ).lean().exec();
  }

  /**
   * Atomically reserves seats in course_offerings.slots and updates or creates
   * the advising student's schedule inside a MongoDB transaction.
   */
  async commitAssignSlots(
    input: CommitAssignSlotsInput
  ): Promise<ScheduleDocument> {
    const connection = await connectToDatabase();
    const session = await connection.startSession();
    const termObjectId = new Types.ObjectId(input.termId);

    try {
      const updatedSchedule = await session.withTransaction(async () => {
        // Courses requested as extra hours require a settled approved entitlement.
        // Touch its request in this transaction so a concurrent refund cannot race slot assignment.
        const requests = connection.connection.db!.collection("extra_hours_requests");
        const related = await requests.find({ studentId: input.studentId, term: termObjectId,
          "courses.code": input.courseCode, coordinatorDecision: { $ne: "withdrawn" } }, { session }).toArray();
        let attributedSlots = input.newSlots;
        if (related.length) {
          const active = related.filter(request => request.coordinatorDecision === "approved" &&
            ["paid", "deferredToNextInstallment"].includes(request.settlementStatus) && request.financialRecordId && !request.reversedAt && !request.paymentReconciliationRequired);
          if (active.length !== 1) throw new SlotReservationConflictError("This extra-hours course requires a successfully settled approved request.");
          const request = active[0];
          const record = await connection.connection.db!.collection("financial_records").findOne({
            _id: request.financialRecordId, studentId: input.studentId, extraHoursRequestId: request._id, term: termObjectId,
            amount: request.totalCost, currency: "EGP",
            ...(request.settlementStatus === "paid" ? { recordType: "payment", status: "paid", settlementOption: { $in: ["wallet", "gateway"] } } :
              { recordType: "deferredCharge", status: "deferred", settlementOption: "installment" }),
          }, { session });
          if (!record) throw new SlotReservationConflictError("The extra-hours financial confirmation is unavailable.");
          const locked = await requests.updateOne({ _id: request._id, settlementStatus: request.settlementStatus,
            financialRecordId: request.financialRecordId, reversedAt: null }, { $inc: { entitlementRevision: 1 } }, { session });
          if (locked.modifiedCount !== 1) throw new SlotReservationConflictError("The extra-hours entitlement changed. Refresh and try again.");
          attributedSlots = input.newSlots.map(slot => ({ ...slot, extraHoursRequestId: String(request._id) }));
        }
        // 1. Atomically reserve each slot's capacity
        for (const slot of input.newSlots) {
          const result = await CourseOffering.updateOne(
            {
              term: termObjectId,
              courseCode: slot.courseCode,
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
            }
          ).exec();

          if (result.modifiedCount !== 1) {
            throw new SlotReservationConflictError(
              `Slot '${slot.slotId}' no longer has an available seat.`
            );
          }
        }

        // 2. Fetch existing schedule to combine slots if updating
        const existingSchedule = await Schedule.findOne({
          studentId: input.studentId,
          term: termObjectId,
        }).session(session).exec();

        const combinedSlots = existingSchedule
          ? [...existingSchedule.assignedSlots, ...attributedSlots]
          : attributedSlots;

        // Keep selected courses separate from their still-incomplete meeting slots.
        const distinctCourses = [
          ...new Set([
            ...selectedCourseCodes(existingSchedule?.selectedCourses),
            ...combinedSlots.map((s) => s.courseCode),
          ]),
        ];
        const courseDocs = await Course.find(
          { code: { $in: distinctCourses } },
          { code: 1, creditHours: 1 }
        ).session(session).lean().exec();

        const totalHours = courseDocs.reduce(
          (sum, c) => sum + (typeof c.creditHours === "number" ? c.creditHours : 0),
          0
        );

        const targetSchedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term: termObjectId },
          {
            $set: {
              academicYear: input.academicYear,
              season: (input.season as "Winter" | "Spring" | "Summer") || undefined,
              studentType: "advisingStudent",
              studyGroup: null,
              status: "draft",
              totalCreditHours: totalHours,
              selectedCourses: mergeSelectedCourses(existingSchedule?.selectedCourses, distinctCourses),
              hasBachelorProject: false,
              validationStatus: { isValid: false, issues: [] },
              assignedSlots: combinedSlots,
            },
            $setOnInsert: {
              version: 1,
              reopenReason: null,
            },
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
            runValidators: true,
            session,
          }
        ).exec();

        if (!targetSchedule) {
          throw new Error("Schedule assignment failed to save document.");
        }

        // 3. Update student's workflow status from notStarted to draft if applicable
        await User.updateOne(
          {
            studentId: input.studentId,
            role: "advisingStudent",
            workflowStatus: "notStarted",
          },
          {
            $set: {
              workflowStatus: "draft",
              workflowUpdatedAt: new Date(),
            },
          },
          { session }
        ).exec();

        return targetSchedule;
      });

      return updatedSchedule;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Atomically changes an already assigned slot for a student (Requirement 77).
   * Releases one seat on oldSlotId and reserves one seat on newSlot.
   */
  async commitChangeSlot(input: {
    studentId: string;
    termId: string;
    courseCode: string;
    oldSlotId: string;
    newSlot: AssignedSlotDTO;
  }): Promise<ScheduleDocument> {
    await connectToDatabase();

    const session = await mongoose.startSession();
    try {
      const updatedSchedule = await session.withTransaction(async () => {
        const termObjectId = new Types.ObjectId(input.termId);

        // 1. Release seat on old slot
        const releaseResult = await CourseOffering.updateOne(
          {
            term: termObjectId,
            courseCode: input.courseCode,
            "slots.slotId": input.oldSlotId,
          },
          {
            $inc: {
              "slots.$[slot].assignedCount": -1,
              "slots.$[slot].remainingCapacity": 1,
            },
          },
          {
            session,
            arrayFilters: [{ "slot.slotId": input.oldSlotId }],
          }
        ).exec();

        if (releaseResult.modifiedCount !== 1) {
          throw new SlotReservationConflictError(
            `Old slot '${input.oldSlotId}' could not be released.`
          );
        }

        // 2. Reserve seat on new slot (gated on remainingCapacity > 0)
        const reserveResult = await CourseOffering.updateOne(
          {
            term: termObjectId,
            courseCode: input.courseCode,
            slots: {
              $elemMatch: {
                slotId: input.newSlot.slotId,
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
            arrayFilters: [{ "slot.slotId": input.newSlot.slotId }],
          }
        ).exec();

        if (reserveResult.modifiedCount !== 1) {
          throw new SlotReservationConflictError(
            `New slot '${input.newSlot.slotId}' no longer has an available seat.`
          );
        }

        // 3. Atomically replace the slot in student's schedule
        const targetSchedule = await Schedule.findOne({
          studentId: input.studentId,
          term: termObjectId,
        })
          .session(session)
          .exec();

        if (!targetSchedule) {
          throw new Error(`Schedule for student '${input.studentId}' was not found.`);
        }

        const slotIndex = targetSchedule.assignedSlots.findIndex(
          (s) => s.slotId === input.oldSlotId
        );

        if (slotIndex === -1) {
          throw new Error(
            `Slot '${input.oldSlotId}' is not currently assigned to student '${input.studentId}'.`
          );
        }

        // Keep the funding entitlement when staff replace a meeting slot.
        const fundingRequest = targetSchedule.assignedSlots[slotIndex].extraHoursRequestId;
        targetSchedule.set(`assignedSlots.${slotIndex}`, { ...input.newSlot, extraHoursRequestId: fundingRequest ?? null });
        targetSchedule.status = "draft";
        await targetSchedule.save({ session });

        return targetSchedule;
      });

      return updatedSchedule;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Atomically removes an assigned slot from a student's schedule (Requirement 78).
   * Releases one seat on the slot in course_offerings (+1 remainingCapacity)
   * and pulls the slot from the student's schedule document.
   * Recalculates totalCreditHours if all slots of a course are removed.
   */
  async commitRemoveSlot(input: {
    studentId: string;
    termId: string;
    courseCode: string;
    slotId: string;
  }): Promise<ScheduleDocument> {
    await connectToDatabase();

    const session = await mongoose.startSession();
    try {
      const updatedSchedule = await session.withTransaction(async () => {
        const termObjectId = new Types.ObjectId(input.termId);

        // 1. Release seat on the slot in course_offerings
        const releaseResult = await CourseOffering.updateOne(
          {
            term: termObjectId,
            courseCode: input.courseCode,
            "slots.slotId": input.slotId,
          },
          {
            $inc: {
              "slots.$[slot].assignedCount": -1,
              "slots.$[slot].remainingCapacity": 1,
            },
          },
          {
            session,
            arrayFilters: [{ "slot.slotId": input.slotId }],
          }
        ).exec();

        if (releaseResult.modifiedCount !== 1) {
          throw new SlotReservationConflictError(
            `Slot '${input.slotId}' could not be released in course offering.`
          );
        }

        // 2. Pull slot from student's schedule document
        const targetSchedule = await Schedule.findOne({
          studentId: input.studentId,
          term: termObjectId,
        })
          .session(session)
          .exec();

        if (!targetSchedule) {
          throw new Error(`Schedule for student '${input.studentId}' was not found.`);
        }

        const slotIndex = targetSchedule.assignedSlots.findIndex(
          (s) => s.slotId === input.slotId
        );

        if (slotIndex === -1) {
          throw new Error(
            `Slot '${input.slotId}' is not currently assigned to student '${input.studentId}'.`
          );
        }

        targetSchedule.assignedSlots.splice(slotIndex, 1);

        // Recalculate total credit hours
        const distinctCourses = [
          ...new Set([
            ...selectedCourseCodes(targetSchedule.selectedCourses),
            ...targetSchedule.assignedSlots.map((s) => s.courseCode),
          ]),
        ];
        const courseDocs = await Course.find(
          { code: { $in: distinctCourses } },
          { code: 1, creditHours: 1 }
        )
          .session(session)
          .lean()
          .exec();

        const totalHours = courseDocs.reduce(
          (sum, c) => sum + (typeof c.creditHours === "number" ? c.creditHours : 0),
          0
        );

        targetSchedule.totalCreditHours = totalHours;
        targetSchedule.status = "draft";
        await targetSchedule.save({ session });

        return targetSchedule;
      });

      return updatedSchedule;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Requirement 80: Atomically mark an advising student's schedule as readyForStudentReview.
   * Updates Schedule validationStatus and status, and User workflowStatus.
   */
  async commitMarkReadyForReview(input: {
    studentId: string;
    termId: string;
    totalCreditHours: number;
  }): Promise<MarkReadyForReviewResult> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(input.termId)) {
      throw new Error(`Invalid term ID '${input.termId}'`);
    }

    const termObjectId = new Types.ObjectId(input.termId);
    const { studentNotificationRepository } = await import("./studentNotification.repository");
    await studentNotificationRepository.prepare();
    const session = await mongoose.startSession();

    try {
      const updatedSchedule = await session.withTransaction(async () => {
        const schedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term: termObjectId },
          {
            $set: {
              status: "readyForStudentReview",
              totalCreditHours: input.totalCreditHours,
              "validationStatus.isValid": true,
              "validationStatus.issues": [],
            },
            $inc: { version: 1 },
          },
          { new: true, session }
        ).exec();

        if (!schedule) {
          throw new SlotReservationConflictError(
            `Schedule for student '${input.studentId}' was not found.`
          );
        }

        await User.updateOne(
          { studentId: input.studentId },
          {
            $set: {
              workflowStatus: "readyForStudentReview",
              workflowUpdatedAt: new Date(),
            },
          },
          { session }
        ).exec();

        await studentNotificationRepository.publish({ studentId: input.studentId,
          entityId: String(schedule._id), event: "scheduleReady", revision: schedule.version }, session);
        return schedule;
      });

      return {
        scheduleId: updatedSchedule._id.toString(),
        studentId: updatedSchedule.studentId,
        termId: input.termId,
        status: updatedSchedule.status as ScheduleStatus,
        version: updatedSchedule.version,
        totalCreditHours: updatedSchedule.totalCreditHours,
      };
    } finally {
      await session.endSession();
    }
  }

  /**
   * Requirement 81: Check for any pending slot-change requests or unresolved extra-hours requests.
   */
  async findBlockingRequests(
    studentId: string,
    termId: string
  ): Promise<{ pendingSlotChangesCount: number; unresolvedExtraHoursCount: number }> {
    await connectToDatabase();
    const termObjectId = Types.ObjectId.isValid(termId) ? new Types.ObjectId(termId) : null;
    const termQuery = termObjectId ? { $in: [termObjectId, termId] } : termId;

    let pendingSlotChangesCount = 0;
    try {
      pendingSlotChangesCount = await mongoose.connection
        .collection("slot_change_requests")
        .countDocuments({
          studentId,
          term: termQuery,
          status: "pending",
        });
    } catch {
      // Collection may not exist yet in fresh database
      pendingSlotChangesCount = 0;
    }

    const unresolvedExtraHoursCount = await mongoose.connection
      .collection("extra_hours_requests")
      .countDocuments({
        studentId,
        term: termQuery,
        $or: [
          { coordinatorDecision: "pending" },
          {
            coordinatorDecision: "approved",
            $or: [
              { settlementStatus: "awaitingPaymentChoice" },
              { settlementStatus: null },
            ],
          },
        ],
      });

    return {
      pendingSlotChangesCount,
      unresolvedExtraHoursCount,
    };
  }

  /**
   * Requirement 81: Atomically process and finalize an advising student's schedule.
   * Updates Schedule status to "processed", validationStatus, version, and User workflowStatus to "processed".
   */
  async commitProcessSchedule(input: {
    studentId: string;
    termId: string;
    totalCreditHours: number;
    staff?: ScheduleActivityStaff | null;
  }): Promise<ProcessScheduleResult> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(input.termId)) {
      throw new Error(`Invalid term ID '${input.termId}'`);
    }

    const termObjectId = new Types.ObjectId(input.termId);
    const { studentNotificationRepository } = await import("./studentNotification.repository");
    await studentNotificationRepository.prepare();
    const session = await mongoose.startSession();

    try {
      const updatedSchedule = await session.withTransaction(async () => {
        // Request submission also writes the schedule, so concurrent submission
        // and processing conflict and retry against the latest pending state.
        const pending = await mongoose.connection.collection("slot_change_requests")
          .countDocuments({ studentId: input.studentId, term: { $in: [termObjectId, input.termId] }, status: "pending" }, { session });
        if (pending) throw new SlotReservationConflictError("Resolve all pending slot-change requests before processing this schedule.");
        const schedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term: termObjectId, status: "readyForStudentReview" },
          {
            $set: {
              status: "processed",
              totalCreditHours: input.totalCreditHours,
              "validationStatus.isValid": true,
              "validationStatus.issues": [],
            },
            $inc: { version: 1 },
          },
          { new: true, session }
        ).exec();

        if (!schedule) {
          throw new SlotReservationConflictError(
            `Schedule for student '${input.studentId}' was not found.`
          );
        }

        await User.updateOne(
          { studentId: input.studentId },
          {
            $set: {
              workflowStatus: "processed",
              workflowUpdatedAt: new Date(),
            },
          },
          { session }
        ).exec();

        // Requirement 123: recorded in the same transaction as the status change.
        await scheduleActivityRepository.record({
          studentId: input.studentId,
          scheduleId: String(schedule._id),
          termId: input.termId,
          action: "processSchedule",
          scheduleVersion: schedule.version,
          previousStatus: "readyForStudentReview",
          newStatus: "processed",
          staff: input.staff ?? null,
          occurredAt: new Date(),
        }, session);

        await studentNotificationRepository.publish({ studentId: input.studentId,
          entityId: String(schedule._id), event: "scheduleProcessed", revision: schedule.version }, session);
        return schedule;
      });

      return {
        scheduleId: updatedSchedule._id.toString(),
        studentId: updatedSchedule.studentId,
        termId: input.termId,
        status: updatedSchedule.status as ScheduleStatus,
        version: updatedSchedule.version,
        totalCreditHours: updatedSchedule.totalCreditHours,
      };
    } finally {
      await session.endSession();
    }
  }

  /**
   * Requirement 82: Atomically reopen a processed advising schedule with a required reason.
   * Resets status to "reopened", records reopenReason, resets validationStatus to false,
   * increments version, and updates User workflowStatus to "reopened".
   */
  async commitReopenSchedule(input: {
    studentId: string;
    termId: string;
    reason: string;
    actorId?: string;
    staff?: ScheduleActivityStaff | null;
  }): Promise<ReopenScheduleResult> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(input.termId)) {
      throw new Error(`Invalid term ID '${input.termId}'`);
    }

    const termObjectId = new Types.ObjectId(input.termId);
    const { studentNotificationRepository } = await import("./studentNotification.repository");
    await studentNotificationRepository.prepare();
    const session = await mongoose.startSession();

    try {
      const updatedSchedule = await session.withTransaction(async () => {
        const schedule = await Schedule.findOneAndUpdate(
          { studentId: input.studentId, term: termObjectId },
          {
            $set: {
              status: "reopened",
              reopenReason: input.reason,
              "validationStatus.isValid": false,
              "validationStatus.issues": [],
            },
            $inc: { version: 1 },
          },
          { new: true, session }
        ).exec();

        if (!schedule) {
          throw new SlotReservationConflictError(
            `Schedule for student '${input.studentId}' was not found.`
          );
        }

        await User.updateOne(
          { studentId: input.studentId },
          {
            $set: {
              workflowStatus: "reopened",
              workflowUpdatedAt: new Date(),
            },
          },
          { session }
        ).exec();

        // Requirement 123: recorded in the same transaction, with the version,
        // staff details and reason the history must show.
        await scheduleActivityRepository.record({
          studentId: input.studentId,
          scheduleId: String(schedule._id),
          termId: input.termId,
          action: "reopenSchedule",
          scheduleVersion: schedule.version,
          previousStatus: "processed",
          newStatus: "reopened",
          staff: input.staff ?? (input.actorId ? { id: input.actorId, fullName: "", email: "", role: "" } : null),
          reopeningReason: input.reason,
          occurredAt: new Date(),
        }, session);

        await studentNotificationRepository.publish({ studentId: input.studentId,
          entityId: String(schedule._id), event: "scheduleReopened", revision: schedule.version }, session);
        return schedule;
      });

      return {
        scheduleId: updatedSchedule._id.toString(),
        studentId: updatedSchedule.studentId,
        termId: input.termId,
        status: updatedSchedule.status as ScheduleStatus,
        version: updatedSchedule.version,
        reopenReason: updatedSchedule.reopenReason || input.reason,
        totalCreditHours: updatedSchedule.totalCreditHours,
      };
    } finally {
      await session.endSession();
    }
  }
}

export const scheduleSlotAssignmentRepository = new ScheduleSlotAssignmentRepository();
