import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  ACADEMIC_STANDINGS,
  ACCOUNT_STATUSES,
  ADVISING_REASONS,
  FACULTIES,
  FORMAT_PATTERNS,
  MAJORS,
  PREFERENCE_KINDS,
  TRANSCRIPT_SEASONS,
  USER_ROLES,
  WORKFLOW_STATUSES_ADVISING,
  WORKFLOW_STATUSES_NORMAL,
} from "@/constants";
import type {
  AcademicRecord,
  SchedulingPreferences,
} from "@/types/academicHistory.types";

export interface IUserDocument extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  role: (typeof USER_ROLES)[number];
  accountStatus: (typeof ACCOUNT_STATUSES)[number];
  passwordChangedAt?: Date | null;
  sessionsRevokedAt?: Date | null;
  resetOtp?: {
    codeHash: string;
    expiresAt: Date;
    requestedAt: Date;
    attempts: number;
  } | null;
  studentId?: string;
  faculty?: (typeof FACULTIES)[number];
  major?: (typeof MAJORS)[number];
  currentSemester?: number;
  studyGroup?: number;
  academicStanding?: (typeof ACADEMIC_STANDINGS)[number];
  gpa?: number;
  assignedAdvisorId?: mongoose.Types.ObjectId | null;
  advisorRevision: number;
  advisorHistory?: Array<{
    advisorId: mongoose.Types.ObjectId;
    assignedAt: Date;
    unassignedAt: Date | null;
  }>;
  workflowStatus?:
    | (typeof WORKFLOW_STATUSES_NORMAL)[number]
    | (typeof WORKFLOW_STATUSES_ADVISING)[number];
  blockingStep?: string | null;
  workflowUpdatedAt?: Date | null;
  advisingReason?: (typeof ADVISING_REASONS)[number];
  academicRecord?: AcademicRecord;
  preferences?: SchedulingPreferences;
  inAdvisingSystem?: boolean;
  walletBalance?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const CompletedCourseSchema = new Schema(
  {
    code: { type: String, required: true, trim: true },
    grade: { type: String, required: true, trim: true },
    academicYear: {
      type: String,
      required: true,
      match: FORMAT_PATTERNS.ACADEMIC_YEAR,
    },
    season: { type: String, enum: TRANSCRIPT_SEASONS, required: true },
  },
  { _id: false }
);

const PreferenceSchema = new Schema(
  {
    kind: { type: String, enum: PREFERENCE_KINDS, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    priority: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const UserSchema = new Schema<IUserDocument>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: "active",
    },
    resetOtp: {
      type: new Schema(
        {
          codeHash: { type: String, required: true },
          expiresAt: { type: Date, required: true },
          requestedAt: { type: Date, required: true },
          attempts: { type: Number, min: 0, default: 0 },
        },
        { _id: false }
      ),
      default: null,
    },
    passwordChangedAt: { type: Date, default: null },
    sessionsRevokedAt: { type: Date, default: null },
    studentId: {
      type: String,
      trim: true,
      match: FORMAT_PATTERNS.STUDENT_ID,
    },
    faculty: { type: String, enum: FACULTIES },
    major: { type: String, enum: MAJORS },
    currentSemester: { type: Number, min: 1, max: 10 },
    studyGroup: { type: Number, min: 1 },
    academicStanding: { type: String, enum: ACADEMIC_STANDINGS },
    gpa: { type: Number, min: 0, max: 5 },
    assignedAdvisorId: {
      type: Schema.Types.ObjectId,
      ref: "users",
      default: null,
    },
    advisorHistory: {
      type: [
        new Schema(
          {
            advisorId: {
              type: Schema.Types.ObjectId,
              ref: "users",
              required: true,
            },
            assignedAt: { type: Date, required: true },
            unassignedAt: { type: Date, default: null },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    workflowStatus: {
      type: String,
      enum: [...WORKFLOW_STATUSES_NORMAL, ...WORKFLOW_STATUSES_ADVISING],
    },
    blockingStep: { type: String, default: null },
    workflowUpdatedAt: { type: Date, default: null },
    advisingReason: { type: String, enum: ADVISING_REASONS },
    academicRecord: {
      completedHours: { type: Number, min: 0, default: 0 },
      completed: { type: [CompletedCourseSchema], default: [] },
      current: { type: [String], default: [] },
      remaining: { type: [String], default: [] },
      failed: { type: [String], default: [] },
      unattended: { type: [String], default: [] },
    },
    preferences: {
      term: { type: Schema.Types.ObjectId, ref: "terms", default: null },
      ranked: {
        type: [PreferenceSchema],
        default: [],
        validate: {
          validator: (items: Array<{ priority: number }>) => {
            const priorities = items
              .map((item) => item.priority)
              .sort((a, b) => a - b);
            return (
              new Set(priorities).size === priorities.length &&
              priorities.every((priority, index) => priority === index + 1)
            );
          },
          message: "Preference priorities must be unique and continuous",
        },
      },
      note: { type: String, trim: true, maxlength: 1000, default: "" },
      updatedAt: { type: Date, default: null },
    },
    inAdvisingSystem: { type: Boolean, default: false },
    advisorRevision: { type: Number, default: 0 },
    walletBalance: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: "users" }
);

UserSchema.index(
  { studentId: 1 },
  { unique: true, partialFilterExpression: { studentId: { $type: "string" } } }
);
UserSchema.index({ role: 1, assignedAdvisorId: 1 });

export const User: Model<IUserDocument> =
  (mongoose.models.users as Model<IUserDocument>) ||
  mongoose.model<IUserDocument>("users", UserSchema, "users");

export default User;
