import "server-only";
import { studentNotificationRepository } from "./studentNotification.repository";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { FinancialRecord } from "@/models/FinancialRecord";
import { Schedule } from "@/models/Schedule";
import { User } from "@/models/User";
import { FinancialReversalRequest } from "@/models/FinancialReversalRequest";
import {
  ExtraHoursFinancialReversalConflictError,
  ExtraHoursFinancialReversalDataError,
  ExtraHoursFinancialReversalNotFoundError,
} from "@/services/extraHoursFinancialReversal.errors";
import type { ExtraHoursFinancialReversalRepository } from "@/types/extraHoursFinancialReversal.types";
import type { IScheduleSlot } from "@/types/slot.types";
import { removeExtraHoursRequestSlots, UnattributedExtraHoursScheduleError } from "@/utils/extraHoursFinancialReversal.utils";
import { normalizeWalletAmount } from "@/utils/wallet.utils";
import { selectedCourseCode, selectedCourseCodes } from "@/utils/selectedCourses";

function requestCourseCodes(request: Record<string, unknown>): string[] {
  if (!Array.isArray(request.courses) || request.courses.length === 0) {
    throw new ExtraHoursFinancialReversalDataError("The linked extra-hours request has no course details.");
  }
  const codes = request.courses.map(course => {
    if (!course || typeof course !== "object" || !("code" in course) ||
      typeof course.code !== "string" || !course.code.trim()) {
      throw new ExtraHoursFinancialReversalDataError("The linked extra-hours request has invalid course details.");
    }
    return course.code.trim();
  });
  return [...new Set(codes)];
}

export class ExtraHoursFinancialReversalMongoRepository implements ExtraHoursFinancialReversalRepository {
  async findAccount(userId: string) {
    await connectToDatabase();
    const user = await User.findById(userId).select("_id role accountStatus").lean().exec();
    return user ? {
      id: String(user._id),
      role: user.role,
      accountStatus: user.accountStatus,
    } : null;
  }

  async reverseRecord(input: {
    financialRecordId: string;
    actorId: string;
    reason: string;
    refundReference: string;
    now: Date;
  }, existingSession?: ClientSession) {
    const connection = await connectToDatabase();
    const database = connection.connection.db;
    if (!database) throw new Error("MongoDB database handle is unavailable.");
    const recordId = new Types.ObjectId(input.financialRecordId);
    const actorId = new Types.ObjectId(input.actorId);
    const requests = database.collection("extra_hours_requests");
    if (!existingSession) await studentNotificationRepository.prepare();
    if (!existingSession) await FinancialReversalRequest.init();
    const session = existingSession ?? await connection.startSession();

    try {
      const reverse = async () => {
        const record = await FinancialRecord.findById(recordId).session(session).lean().exec();
        if (!record) throw new ExtraHoursFinancialReversalNotFoundError("Financial record not found.");
        if (!(record.extraHoursRequestId instanceof Types.ObjectId)) {
          throw new ExtraHoursFinancialReversalConflictError("This financial record is not linked to an extra-hours request.");
        }

        const request = await requests.findOne({
          _id: record.extraHoursRequestId,
          studentId: record.studentId,
          financialRecordId: record._id,
          coordinatorDecision: "approved",
        }, { session });
        if (!request) {
          throw new ExtraHoursFinancialReversalConflictError(
            "The linked request is missing, mismatched, or no longer eligible for reversal.",
          );
        }
        if (!request.term || String(request.term) !== String(record.term)) {
          throw new ExtraHoursFinancialReversalConflictError(
            "The linked request and charge do not belong to the same academic term.",
          );
        }
        const codes = requestCourseCodes(request);
        const paid = record.recordType === "payment" && record.status === "paid" &&
          (record.settlementOption === "wallet" || record.settlementOption === "gateway") &&
          request.settlementOption === record.settlementOption &&
          request.settlementStatus === "paid";
        const deferred = record.recordType === "deferredCharge" && record.status === "deferred" &&
          record.settlementOption === "installment" &&
          request.settlementOption === "installment" &&
          request.settlementStatus === "deferredToNextInstallment";
        const requestAlreadyReversed = request.reversalReason != null ||
          request.reversedBy != null || request.reversedAt != null;
        if ((!paid && !deferred) || record.reversalReason != null ||
          record.reversedBy != null || record.reversedAt != null || requestAlreadyReversed) {
          throw new ExtraHoursFinancialReversalConflictError(
            "This charge is no longer eligible for a refund or cancellation.",
          );
        }
        const amount = normalizeWalletAmount(record.amount);
        const requestAmount = normalizeWalletAmount(request.totalCost);
        if (requestAmount === null || requestAmount !== amount) {
          throw new ExtraHoursFinancialReversalConflictError(
            "The charge amount does not match the linked extra-hours request.",
          );
        }
        if (amount === null || amount <= 0 || record.currency !== "EGP" ||
          !record.term || !Types.ObjectId.isValid(record.term)) {
          throw new ExtraHoursFinancialReversalDataError("The charge contains invalid financial data.");
        }

        let walletBalance: number | null = null;
        let previousWalletBalance: number | null = null;
        let studentUserId: Types.ObjectId | null = null;
        if (paid) {
          const student = await User.findOne({
            studentId: record.studentId,
            role: "advisingStudent",
          }).select("_id walletBalance").session(session).lean().exec();
          const currentBalance = student ? normalizeWalletAmount(student.walletBalance) : null;
          if (!student || currentBalance === null) {
            throw new ExtraHoursFinancialReversalDataError("The student's wallet balance is unavailable.");
          }
          studentUserId = student._id;
          previousWalletBalance = currentBalance;
          walletBalance = normalizeWalletAmount(currentBalance + amount);
          if (walletBalance === null) {
            throw new ExtraHoursFinancialReversalDataError("The refund would exceed the supported wallet balance.");
          }
        }

        const termId = new Types.ObjectId(String(record.term));
        const schedule = await Schedule.findOne({
          studentId: record.studentId,
          term: termId,
        }).session(session).exec();
        if (schedule) {
          const slots: IScheduleSlot[] = schedule.assignedSlots.map(slot => ({
            courseCode: slot.courseCode,
            slotId: slot.slotId,
            type: slot.type,
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room,
            extraHoursRequestId: slot.extraHoursRequestId ? String(slot.extraHoursRequestId) : null,
          }));
          let plan: ReturnType<typeof removeExtraHoursRequestSlots>;
          try {
            plan = removeExtraHoursRequestSlots(slots, String(request._id), codes);
          } catch (error) {
            if (error instanceof UnattributedExtraHoursScheduleError) {
              throw new ExtraHoursFinancialReversalConflictError(error.message);
            }
            throw error;
          }

          const removedCodes = new Set(plan.removed.map(slot => slot.courseCode));
          const remainingSelections = (schedule.selectedCourses ?? []).filter(value => {
            const code = selectedCourseCode(value);
            const owner = value && typeof value === "object" ? value.extraHoursRequestId : null;
            if (owner && String(owner) === String(request._id)) return false;
            if (removedCodes.has(code)) return false;
            if (codes.includes(code) && !owner) {
              throw new ExtraHoursFinancialReversalConflictError("A selected extra-hours course has no request attribution. Resolve its ownership before reversal.");
            }
            return true;
          });

          if (plan.removed.length > 0 || remainingSelections.length !== (schedule.selectedCourses?.length ?? 0)) {
            for (const slot of plan.removed) {
              const released = await CourseOffering.updateOne({
                term: termId,
                courseCode: slot.courseCode,
                slots: { $elemMatch: { slotId: slot.slotId, assignedCount: { $gt: 0 } } },
                $expr: {
                  $anyElementTrue: [{
                    $map: {
                      input: "$slots",
                      as: "candidate",
                      in: {
                        $and: [
                          { $eq: ["$$candidate.slotId", slot.slotId] },
                          { $in: [{ $type: "$$candidate.assignedCount" }, ["double", "int", "long", "decimal"]] },
                          { $in: [{ $type: "$$candidate.remainingCapacity" }, ["double", "int", "long", "decimal"]] },
                          { $in: [{ $type: "$$candidate.maxCapacity" }, ["double", "int", "long", "decimal"]] },
                          { $gt: ["$$candidate.assignedCount", 0] },
                          { $lt: ["$$candidate.remainingCapacity", "$$candidate.maxCapacity"] },
                        ],
                      },
                    },
                  }],
                },
              }, {
                $inc: {
                  "slots.$[slot].assignedCount": -1,
                  "slots.$[slot].remainingCapacity": 1,
                },
              }, {
                session,
                arrayFilters: [{ "slot.slotId": slot.slotId }],
              }).exec();
              if (released.modifiedCount !== 1) {
                throw new ExtraHoursFinancialReversalDataError(
                  "A related course seat could not be released; no changes were committed.",
                );
              }
            }

            const remainingCodes = [...new Set([...selectedCourseCodes(remainingSelections), ...plan.remaining.map(slot => slot.courseCode)])];
            const courses = remainingCodes.length
              ? await Course.find({ code: { $in: remainingCodes } }).select("code creditHours").session(session).lean().exec()
              : [];
            if (courses.length !== remainingCodes.length ||
              courses.some(course => typeof course.creditHours !== "number" ||
                !Number.isFinite(course.creditHours) || course.creditHours < 0)) {
              throw new ExtraHoursFinancialReversalDataError(
                "The remaining schedule cannot be recalculated from catalogue data; no changes were committed.",
              );
            }
            const totalCreditHours = courses.reduce((total, course) => total + (course.creditHours ?? 0), 0);
            const scheduleUpdate = await Schedule.updateOne({
              _id: schedule._id,
              version: schedule.version,
            }, {
              $set: { assignedSlots: plan.remaining, totalCreditHours,
                ...(schedule.selectedCourses ? { selectedCourses: remainingSelections } : {}) },
              $inc: { version: 1 },
            }, { session }).exec();
            if (scheduleUpdate.modifiedCount !== 1) {
              throw new ExtraHoursFinancialReversalConflictError(
                "The schedule changed during reversal. Refresh and try again.",
              );
            }
          }
        }

        if (paid && walletBalance !== null) {
          const credited = await User.updateOne({
            _id: studentUserId,
            walletBalance: previousWalletBalance,
          }, { $set: { walletBalance } }, { session }).exec();
          if (credited.modifiedCount !== 1) {
            throw new ExtraHoursFinancialReversalConflictError(
              "The wallet changed during reversal. Refresh and try again.",
            );
          }
        }

        const reversedStatus = paid ? "refunded" : "cancelled";
        const updatedRecord = await FinancialRecord.updateOne({
          _id: record._id,
          studentId: record.studentId,
          extraHoursRequestId: record.extraHoursRequestId,
          term: record.term,
          recordType: record.recordType,
          settlementOption: record.settlementOption,
          amount: record.amount,
          status: record.status,
          reversalReason: null,
          reversedBy: null,
          reversedAt: null,
        }, {
          $set: {
            status: reversedStatus,
            reversalReason: input.reason,
            reversedBy: actorId,
            reversedAt: input.now,
          },
        }, { session }).exec();
        if (updatedRecord.modifiedCount !== 1) {
          throw new ExtraHoursFinancialReversalConflictError(
            "This charge was already reversed. Refresh the financial records.",
          );
        }

        const requestUpdate = await requests.updateOne({
          _id: request._id,
          financialRecordId: record._id,
          coordinatorDecision: "approved",
          settlementStatus: request.settlementStatus,
          updatedAt: request.updatedAt,
          reversalReason: null,
          reversedBy: null,
          reversedAt: null,
        }, {
          $set: {
            settlementStatus: reversedStatus,
            reversalReason: input.reason,
            reversedBy: actorId,
            reversedAt: input.now,
            updatedAt: input.now,
          },
        }, { session });
        if (requestUpdate.modifiedCount !== 1) {
          throw new ExtraHoursFinancialReversalConflictError(
            "The linked request changed during reversal. Refresh and try again.",
          );
        }

        await studentNotificationRepository.publish({ studentId: record.studentId, entityId: String(record._id),
          event: paid ? "paymentRefunded" : "chargeCancelled" }, session);
        const resolver = await User.findById(actorId).select("fullName").session(session).lean().exec();
        await FinancialReversalRequest.updateMany({ financialRecordId: record._id, status: "pending" }, {
          $set: { status: "fulfilled", responseNote: input.reason, resolvedBy: actorId,
            resolvedByName: resolver?.fullName ?? null, resolvedAt: input.now },
        }, { session }).exec();

        if (paid && walletBalance !== null) {
          await FinancialRecord.create([{
            studentId: record.studentId,
            extraHoursRequestId: record.extraHoursRequestId,
            term: record.term,
            recordType: "refund",
            amount,
            currency: "EGP",
            settlementOption: "wallet",
            status: "paid",
            referenceNumber: input.refundReference,
            installmentPeriod: null,
            resultingWalletBalance: walletBalance,
            reversalReason: input.reason,
            reversedBy: actorId,
            reversedAt: input.now,
            receiptUrl: null,
            createdAt: input.now,
            updatedAt: input.now,
          }], { session });
          return {
            action: "refund" as const,
            financialRecordId: String(record._id),
            referenceNumber: input.refundReference,
            amount,
            walletBalance,
          };
        }

        return {
          action: "cancel" as const,
          financialRecordId: String(record._id),
          referenceNumber: record.referenceNumber,
          amount,
          walletBalance: null,
        };
      };
      const result = existingSession ? await reverse() : await session.withTransaction(reverse);
      if (!result) throw new Error("Financial reversal transaction did not commit.");
      return result;
    } finally {
      if (!existingSession) await session.endSession();
    }
  }
}

export const extraHoursFinancialReversalRepository = new ExtraHoursFinancialReversalMongoRepository();
