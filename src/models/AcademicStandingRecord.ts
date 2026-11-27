import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ACADEMIC_STANDINGS, FORMAT_PATTERNS, PROBATION_WARNING_EMAIL_STATUSES, STANDING_RECORD_SEASONS } from "@/constants";

/** Requirement 118: a student's academic standing for one regular semester, recorded by a Coordinator. */
const warningSchema = new Schema({
  previousTerm: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  previousTermLabel: { type: String, required: true, maxlength: 64 },
  notifiedAt: { type: Date, required: true },
  emailStatus: { type: String, enum: PROBATION_WARNING_EMAIL_STATUSES, required: true, default: "pending" },
  emailClaimedAt: { type: Date, default: null },
  emailSentAt: { type: Date, default: null },
  emailMessageId: { type: String, default: null, maxlength: 512 },
  emailError: { type: String, default: null, maxlength: 512 },
}, { _id: false });

const academicStandingRecordSchema = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID, immutable: true },
  studentUserId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true, immutable: true },
  academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
  season: { type: String, enum: STANDING_RECORD_SEASONS, required: true },
  /** Chronological key: start year * 2, plus 1 for Spring. Consecutive semesters differ by 1. */
  semesterIndex: { type: Number, required: true },
  standing: { type: String, enum: ACADEMIC_STANDINGS, required: true },
  recordedBy: { type: Schema.Types.ObjectId, ref: "users", required: true },
  recordedByName: { type: String, required: true, maxlength: 160 },
  recordedAt: { type: Date, required: true },
  /** Set once, on the later semester of the first consecutive probation pair; never cleared. */
  probationWarning: { type: warningSchema, default: null },
}, { collection: "academic_standing_records", timestamps: true });

academicStandingRecordSchema.index({ studentId: 1, term: 1 }, { unique: true });
academicStandingRecordSchema.index({ studentId: 1, semesterIndex: -1 });

export type AcademicStandingRecordDocument = InferSchemaType<typeof academicStandingRecordSchema>;
export const AcademicStandingRecord: Model<AcademicStandingRecordDocument> =
  (mongoose.models.academic_standing_records as Model<AcademicStandingRecordDocument> | undefined)
  ?? mongoose.model<AcademicStandingRecordDocument>("academic_standing_records", academicStandingRecordSchema);
