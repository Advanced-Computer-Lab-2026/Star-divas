import mongoose, { Schema, type Document, type Model } from "mongoose";
import { EXTRA_HOURS_DECISIONS, SETTLEMENT_OPTIONS, SETTLEMENT_STATUSES, TERM_SEASONS } from "@/constants";
import type { ExtraHoursEligibilityChecks } from "@/types/extraHours.types";

interface IExtraHoursRequestDocument extends Document {
  studentId: string;
  advisorId: mongoose.Types.ObjectId;
  academicYear: string;
  term: mongoose.Types.ObjectId;
  season: (typeof TERM_SEASONS)[number];
  requestedHours: number;
  courses: Array<{
    courseId: mongoose.Types.ObjectId;
    code: string;
    creditHours: number;
    isRepeat: boolean;
    pricePerHour: number;
    subtotal: number;
  }>;
  totalCost: number;
  eligibilityChecks: ExtraHoursEligibilityChecks;
  coordinatorDecision: (typeof EXTRA_HOURS_DECISIONS)[number];
  coordinatorNote: string | null;
  settlementOption: (typeof SETTLEMENT_OPTIONS)[number] | null;
  settlementStatus: (typeof SETTLEMENT_STATUSES)[number] | null;
  financialRecordId: mongoose.Types.ObjectId | null;
  resolvedBy: mongoose.Types.ObjectId | null;
  submittedAt: Date;
  resolvedAt: Date | null;
  withdrawnBy: mongoose.Types.ObjectId | null;
  withdrawnAt: Date | null;
  reversalReason: string | null;
  reversedBy: mongoose.Types.ObjectId | null;
  reversedAt: Date | null;
}

const courseSchema = new Schema({
  courseId: { type: Schema.Types.ObjectId, ref: "courses", required: true },
  code: { type: String, required: true, trim: true },
  creditHours: { type: Number, required: true, min: 0.1 },
  isRepeat: { type: Boolean, required: true },
  pricePerHour: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
}, { _id: false });

const eligibilitySchema = new Schema({
  probation: { type: Boolean, required: true },
  graduatingWithinOneYear: { type: Boolean, required: true },
  standardAllowance: { type: Number, required: true, min: 0 },
  selectedHours: { type: Number, required: true, min: 0 },
  maximumTotalHours: { type: Number, required: true, min: 0 },
  requestedHoursWithinLimit: { type: Boolean, required: true },
}, { _id: false });

const extraHoursRequestSchema = new Schema<IExtraHoursRequestDocument>({
  studentId: { type: String, required: true },
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  season: { type: String, enum: TERM_SEASONS, required: true },
  requestedHours: { type: Number, required: true, min: 0.1 },
  courses: { type: [courseSchema], required: true, validate: (courses: unknown[]) => courses.length > 0 },
  totalCost: { type: Number, required: true, min: 0 },
  eligibilityChecks: { type: eligibilitySchema, required: true },
  coordinatorDecision: { type: String, enum: EXTRA_HOURS_DECISIONS, required: true, default: "pending" },
  coordinatorNote: { type: String, trim: true, maxlength: 1000, default: null },
  settlementOption: { type: String, enum: [...SETTLEMENT_OPTIONS, null], default: null },
  settlementStatus: { type: String, enum: [...SETTLEMENT_STATUSES, null], default: null },
  financialRecordId: { type: Schema.Types.ObjectId, ref: "financial_records", default: null },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  submittedAt: { type: Date, required: true, default: Date.now },
  resolvedAt: { type: Date, default: null },
  withdrawnBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  withdrawnAt: { type: Date, default: null },
  reversalReason: { type: String, trim: true, default: null },
  reversedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  reversedAt: { type: Date, default: null },
}, {
  timestamps: true,
  collection: "extra_hours_requests",
  autoIndex: false,
});

extraHoursRequestSchema.index({ studentId: 1, term: 1, submittedAt: -1 });
extraHoursRequestSchema.index({ advisorId: 1, submittedAt: -1 });
extraHoursRequestSchema.index({ coordinatorDecision: 1, submittedAt: -1 });
extraHoursRequestSchema.index({ settlementOption: 1, settlementStatus: 1, submittedAt: -1 });

export const ExtraHoursRequest: Model<IExtraHoursRequestDocument> =
  (mongoose.models.extra_hours_requests as Model<IExtraHoursRequestDocument>) ||
  mongoose.model<IExtraHoursRequestDocument>("extra_hours_requests", extraHoursRequestSchema, "extra_hours_requests");

export type { IExtraHoursRequestDocument };
