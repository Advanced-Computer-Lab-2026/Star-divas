import "server-only";
import { Types, type ClientSession } from "mongoose";
import { STANDING_RECORD_SEASONS, type StandingRecordSeason } from "@/constants";
import { connectToDatabase } from "@/lib/db";
import { AcademicStandingRecord } from "@/models/AcademicStandingRecord";
import { Term } from "@/models/Term";
import { User } from "@/models/User";
import { notificationRepository } from "@/repositories/notification.repository";
import type {
  AcademicStandingRepositoryPort, ProbationWarningEmailJob, StandingRecordDTO,
  StandingStudent, StandingTermRef, WarningEmailResult,
} from "@/types/academicStanding.types";
import { probationWarningTargets, semesterIndex, termLabel } from "@/utils/academicStanding.utils";
import { notificationPublishSchema } from "@/validators/notification.validator";

const iso = (value: Date | null | undefined) => (value ? new Date(value).toISOString() : null);
const isRegularSeason = (season: string): season is StandingRecordSeason =>
  (STANDING_RECORD_SEASONS as readonly string[]).includes(season);

export class AcademicStandingRepository implements AcademicStandingRepositoryPort {
  async findStudent(studentId: string): Promise<StandingStudent | null> {
    await connectToDatabase();
    const user = await User.findOne({ studentId })
      .select("_id studentId fullName email role accountStatus assignedAdvisorId")
      .populate<{ assignedAdvisorId: { fullName: string; email: string } | null }>("assignedAdvisorId", "fullName email")
      .lean().exec();
    if (!user?.studentId) return null;
    return {
      userId: String(user._id), studentId: user.studentId, fullName: user.fullName, email: user.email,
      role: user.role, accountStatus: user.accountStatus,
      advisor: user.assignedAdvisorId ? { fullName: user.assignedAdvisorId.fullName, email: user.assignedAdvisorId.email } : null,
    };
  }

  async findTerm(termId: string): Promise<StandingTermRef | null> {
    await connectToDatabase();
    const term = await Term.findById(termId).select("_id academicYear season").lean().exec();
    return term && isRegularSeason(term.season) ? { id: String(term._id), academicYear: term.academicYear, season: term.season } : null;
  }

  async listTerms(): Promise<StandingTermRef[]> {
    await connectToDatabase();
    const terms = await Term.find({ season: { $in: STANDING_RECORD_SEASONS } }).select("_id academicYear season").lean().exec();
    return terms
      .filter((term) => isRegularSeason(term.season))
      .map((term) => ({ id: String(term._id), academicYear: term.academicYear, season: term.season as StandingRecordSeason }))
      .sort((a, b) => semesterIndex(b.academicYear, b.season) - semesterIndex(a.academicYear, a.season));
  }

  async listRecords(studentId: string): Promise<StandingRecordDTO[]> {
    await connectToDatabase();
    const records = await AcademicStandingRecord.find({ studentId }).sort({ semesterIndex: -1 }).lean().exec();
    return records.map((record) => ({
      id: String(record._id), termId: String(record.term), termLabel: termLabel(record),
      standing: record.standing, recordedByName: record.recordedByName, recordedAt: iso(record.recordedAt)!,
      warning: record.probationWarning ? {
        previousTermLabel: record.probationWarning.previousTermLabel,
        notifiedAt: iso(record.probationWarning.notifiedAt)!,
        emailStatus: record.probationWarning.emailStatus,
        emailSentAt: iso(record.probationWarning.emailSentAt),
      } : null,
    }));
  }

  async saveStanding({ student, term, standing, actor, now }: Parameters<AcademicStandingRepositoryPort["saveStanding"]>[0]): Promise<void> {
    const connection = await connectToDatabase();
    // Indexes must exist before the transaction relies on the unique keys.
    await Promise.all([AcademicStandingRecord.init(), notificationRepository.preparePublication()]);
    const session = await connection.startSession();
    try {
      await session.withTransaction(async () => {
        await AcademicStandingRecord.updateOne(
          { studentId: student.studentId, term: new Types.ObjectId(term.id) },
          {
            $set: { standing, recordedBy: new Types.ObjectId(actor.userId), recordedByName: actor.fullName, recordedAt: now },
            $setOnInsert: {
              studentUserId: new Types.ObjectId(student.userId), academicYear: term.academicYear, season: term.season,
              semesterIndex: semesterIndex(term.academicYear, term.season), probationWarning: null,
            },
          },
          { upsert: true, runValidators: true, session },
        ).exec();
        await this.flagWarnings(student, now, session);
        await this.refreshCurrentStanding(student.studentId, session);
      });
    } finally {
      await session.endSession();
    }
  }

  private async flagWarnings(student: StandingStudent, now: Date, session: ClientSession) {
    const records = await AcademicStandingRecord.find({ studentId: student.studentId })
      .select("_id term academicYear season semesterIndex standing probationWarning").session(session).lean().exec();
    for (const { target, previous } of probationWarningTargets(records)) {
      if (target.probationWarning) continue; // Already warned for this pair; the warning is never repeated.
      const previousTermLabel = termLabel(previous);
      const flagged = await AcademicStandingRecord.updateOne(
        { _id: target._id, probationWarning: null },
        { $set: { probationWarning: { previousTerm: previous.term, previousTermLabel, notifiedAt: now, emailStatus: "pending" } } },
        { session, runValidators: true },
      ).exec();
      if (flagged.modifiedCount !== 1) continue;
      // Requirement 118 is for Advising Students; other roles keep the record without an alert.
      if (student.role !== "advisingStudent" || student.accountStatus !== "active") continue;
      const recipient = { id: student.userId, email: student.email, role: student.role };
      await notificationRepository.publishOnce(notificationPublishSchema.parse({
        recipientId: student.userId,
        eventKey: `student:probationWarning:${String(target._id)}`,
        title: "Academic probation warning",
        message: `You have remained on academic probation for two consecutive semesters (${previousTermLabel} and ${termLabel(target)}). `
          + "If you do not leave probation in the following semester, you may be exposed to termination from the university. "
          + "This warning is also sent to your GUC email. Contact your advisor to plan your next semester.",
        category: "academic",
        actionUrl: "/profile",
        relatedEntity: { entityType: "academic_standing_record", entityId: String(target._id) },
      }), recipient, session);
    }
  }

  /** users.academicStanding follows the most recent recorded semester. */
  private async refreshCurrentStanding(studentId: string, session: ClientSession) {
    const latest = await AcademicStandingRecord.findOne({ studentId }).sort({ semesterIndex: -1 })
      .select("standing").session(session).lean().exec();
    if (latest) await User.updateOne({ studentId }, { $set: { academicStanding: latest.standing } }, { session, runValidators: true }).exec();
  }

  async pendingWarningIds(studentId: string): Promise<string[]> {
    await connectToDatabase();
    const records = await AcademicStandingRecord.find({
      studentId, "probationWarning.emailStatus": { $in: ["pending", "failed", "notConfigured"] },
    }).select("_id").lean().exec();
    return records.map((record) => String(record._id));
  }

  /** Atomic claim so two concurrent saves cannot both send the same email. */
  async claimWarningEmail(recordId: string, now: Date): Promise<ProbationWarningEmailJob | null> {
    await connectToDatabase();
    const record = await AcademicStandingRecord.findOneAndUpdate(
      { _id: new Types.ObjectId(recordId), "probationWarning.emailStatus": { $in: ["pending", "failed", "notConfigured"] } },
      { $set: { "probationWarning.emailStatus": "sending", "probationWarning.emailClaimedAt": now } },
      { returnDocument: "after" },
    ).lean().exec();
    if (!record?.probationWarning) return null;
    const student = await this.findStudent(record.studentId);
    if (!student || student.role !== "advisingStudent" || student.accountStatus !== "active") {
      await this.finishWarningEmail(recordId, { status: "failed", error: "Student account is not an active Advising Student." }, now);
      return null;
    }
    return {
      recordId, studentEmail: student.email, studentName: student.fullName,
      previousTermLabel: record.probationWarning.previousTermLabel, termLabel: termLabel(record), advisor: student.advisor,
    };
  }

  async finishWarningEmail(recordId: string, result: WarningEmailResult, now: Date): Promise<void> {
    await connectToDatabase();
    await AcademicStandingRecord.updateOne({ _id: new Types.ObjectId(recordId) }, { $set: {
      "probationWarning.emailStatus": result.status,
      "probationWarning.emailSentAt": result.status === "sent" ? now : null,
      "probationWarning.emailMessageId": result.status === "sent" ? result.messageId : null,
      "probationWarning.emailError": result.status === "failed" ? result.error.slice(0, 500) : null,
    } }).exec();
  }
}

export const academicStandingRepository = new AcademicStandingRepository();
