import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  MANDATORY_REMOVAL_REASONS,
  REQUEST_DECISION_STATUSES,
  TERM_SEASONS,
} from "@/constants";

export interface IMandatoryCourseRemovalRequestDocument extends Document {
  studentId: string;
  advisorId: mongoose.Types.ObjectId;
  academicYear: string;
  term: mongoose.Types.ObjectId;
  season: (typeof TERM_SEASONS)[number];
  courseId: mongoose.Types.ObjectId;
  courseCode: string;
  reason: (typeof MANDATORY_REMOVAL_REASONS)[number];
  explanation: string;
  status: (typeof REQUEST_DECISION_STATUSES)[number];
  coordinatorNote: string | null;
  resolvedBy: mongoose.Types.ObjectId | null;
  submittedAt: Date;
  resolvedAt: Date | null;
}

const MandatoryCourseRemovalRequestSchema =
  new Schema<IMandatoryCourseRemovalRequestDocument>(
    {
      studentId: { type: String, required: true, index: true },
      advisorId: {
        type: Schema.Types.ObjectId,
        ref: "users",
        required: true,
      },
      academicYear: {
        type: String,
        required: true,
        match: /^\d{4}\/\d{4}$/,
      },
      term: {
        type: Schema.Types.ObjectId,
        ref: "terms",
        required: true,
      },
      season: { type: String, enum: TERM_SEASONS, required: true },
      courseId: {
        type: Schema.Types.ObjectId,
        ref: "courses",
        required: true,
      },
      courseCode: { type: String, required: true, trim: true },
      reason: {
        type: String,
        enum: MANDATORY_REMOVAL_REASONS,
        required: true,
      },
      explanation: { type: String, required: true, trim: true },
      status: {
        type: String,
        enum: REQUEST_DECISION_STATUSES,
        required: true,
        default: "pending",
      },
      coordinatorNote: { type: String, trim: true, default: null },
      resolvedBy: {
        type: Schema.Types.ObjectId,
        ref: "users",
        default: null,
      },
      submittedAt: { type: Date, required: true, default: Date.now },
      resolvedAt: { type: Date, default: null },
    },
    {
      timestamps: true,
      collection: "mandatory_course_removal_requests",
    }
  );

MandatoryCourseRemovalRequestSchema.index({
  studentId: 1,
  term: 1,
  courseCode: 1,
  status: 1,
});
MandatoryCourseRemovalRequestSchema.index({ advisorId: 1, status: 1, submittedAt: -1 });

export const MandatoryCourseRemovalRequest: Model<IMandatoryCourseRemovalRequestDocument> =
  (mongoose.models
    .mandatory_course_removal_requests as Model<IMandatoryCourseRemovalRequestDocument>) ||
  mongoose.model<IMandatoryCourseRemovalRequestDocument>(
    "mandatory_course_removal_requests",
    MandatoryCourseRemovalRequestSchema,
    "mandatory_course_removal_requests"
  );

export default MandatoryCourseRemovalRequest;
