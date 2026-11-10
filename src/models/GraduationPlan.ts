import "server-only";
import mongoose, { Schema } from "mongoose";
import { GRADUATION_PLAN_STATUSES, TERM_SEASONS, FORMAT_PATTERNS } from "@/constants";

const GraduationPlanSchema = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  horizonStartTerm: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  status: { type: String, enum: GRADUATION_PLAN_STATUSES, required: true, default: "privateDraft" },
  terms: { type: [new Schema({
    term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
    academicYear: { type: String, required: true, match: FORMAT_PATTERNS.ACADEMIC_YEAR },
    season: { type: String, required: true, enum: TERM_SEASONS },
    courses: { type: [String], default: [] },
    termHours: { type: Number, required: true, min: 0 },
  }, { _id: false })], default: [] },
  exitExamRequestId: { type: Schema.Types.ObjectId, ref: "exit_exam_requests", default: null },
  coordinatorNote: { type: String, maxlength: 2000, default: null },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  submittedAt: { type: Date, default: null }, reviewedAt: { type: Date, default: null },
  reviews: { type: [new Schema({
    decision: { type: String, enum: ["accepted", "rejected"], required: true },
    note: { type: String, required: true, maxlength: 2000 },
    by: { type: Schema.Types.ObjectId, ref: "users", required: true }, at: { type: Date, required: true },
  }, { _id: false })], default: [] },
  version: { type: Number, min: 1, required: true, default: 1 },
}, { collection: "graduation_plans", timestamps: true, versionKey: false });

GraduationPlanSchema.index({ advisorId: 1, status: 1, submittedAt: -1 });
GraduationPlanSchema.index({ status: 1, submittedAt: -1, _id: -1 });
GraduationPlanSchema.index({ studentId: 1, status: 1 });
GraduationPlanSchema.index({ studentId: 1 }, { unique: true, name: "graduation_plan_student_unique" });
export const GraduationPlanModel = mongoose.models.graduation_plans || mongoose.model("graduation_plans", GraduationPlanSchema, "graduation_plans");
