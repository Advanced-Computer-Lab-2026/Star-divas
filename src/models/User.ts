import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  USER_ROLES, ACCOUNT_STATUSES, ACADEMIC_STANDINGS, ADVISING_REASONS,
  FACULTIES, MAJORS, WORKFLOW_STATUSES_ADVISING, WORKFLOW_STATUSES_NORMAL,
} from "@/constants";

// Shared users collection. Coordinate changes with login/profile owners.
const advisorHistorySchema = new Schema({
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  assignedAt: { type: Date, required: true },
  unassignedAt: { type: Date, default: null },
}, { _id: false });

const completedAttemptSchema = new Schema({
  code: { type: String, required: true },
  grade: { type: String, required: true },
  academicYear: { type: String, required: true },
  season: { type: String, required: true },
}, { _id: false });

const userSchema = new Schema({
  fullName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: USER_ROLES, required: true },
  accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: "active" },
  resetOtp: { type: new Schema({ codeHash: String, expiresAt: Date }, { _id: false }), default: null, select: false },
  studentId: { type: String, unique: true, sparse: true },
  faculty: { type: String, enum: FACULTIES },
  major: { type: String, enum: MAJORS },
  currentSemester: Number,
  studyGroup: Number,
  academicStanding: { type: String, enum: ACADEMIC_STANDINGS },
  gpa: Number,
  assignedAdvisorId: { type: Schema.Types.ObjectId, ref: "users", default: null },
  advisorHistory: { type: [advisorHistorySchema], default: [] },
  workflowStatus: { type: String, enum: [...WORKFLOW_STATUSES_NORMAL, ...WORKFLOW_STATUSES_ADVISING] },
  blockingStep: { type: String, default: null },
  workflowUpdatedAt: { type: Date, default: null },
  advisingReason: { type: String, enum: ADVISING_REASONS },
  academicRecord: {
    completedHours: Number,
    completed: [completedAttemptSchema],
    current: [String], remaining: [String], failed: [String], unattended: [String],
  },
  preferences: {
    ranked: [new Schema({ kind: String, value: String, priority: Number }, { _id: false })],
    note: String, updatedAt: Date,
  },
  walletBalance: { type: Number, default: 0 },
  inAdvisingSystem: { type: Boolean, default: false },
  advisorRevision: { type: Number, default: 0 },
}, { collection: "users", timestamps: true });

userSchema.index({ role: 1, assignedAdvisorId: 1 });

export type UserRecord = InferSchemaType<typeof userSchema>;
export const User: Model<UserRecord> = (mongoose.models.users as Model<UserRecord> | undefined) ?? mongoose.model<UserRecord>("users", userSchema);
