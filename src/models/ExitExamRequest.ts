import "server-only";
import mongoose, { Schema } from "mongoose";
import { REQUEST_DECISION_STATUSES, TERM_SEASONS, FORMAT_PATTERNS } from "@/constants";

const ExitExamRequestSchema = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: { type: String, required: true, match: FORMAT_PATTERNS.ACADEMIC_YEAR },
  season: { type: String, enum: TERM_SEASONS, required: true },
  courseId: { type: Schema.Types.ObjectId, ref: "courses", required: true }, courseCode: { type: String, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: REQUEST_DECISION_STATUSES, required: true, default: "pending" },
  coordinatorNote: { type: String, maxlength: 2000, default: null },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  submittedAt: { type: Date, required: true }, resolvedAt: { type: Date, default: null },
  version: { type: Number, min: 1, required: true, default: 1 },
}, { collection: "exit_exam_requests", timestamps: true, versionKey: false });

ExitExamRequestSchema.index({ studentId: 1, term: 1, courseCode: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
ExitExamRequestSchema.index({ status: 1, submittedAt: -1, _id: -1 });
ExitExamRequestSchema.index({ advisorId: 1, submittedAt: -1 });
export const ExitExamRequestModel = mongoose.models.exit_exam_requests || mongoose.model("exit_exam_requests", ExitExamRequestSchema, "exit_exam_requests");
