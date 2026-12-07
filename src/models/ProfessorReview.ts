import mongoose, { Schema, type Types } from "mongoose";
import {
  ASSESSMENT_TAGS, ATTENDANCE_OPTIONS, TEACHING_TAGS,
  type ReviewContent, type ReviewStatus,
} from "@/types/professorReview.types";

export interface ProfessorReviewFields extends ReviewContent {
  _id: string;
  professorId: string;
  professorName: string;
  courseId: Types.ObjectId;
  courseCode: string;
  courseTitle: string;
  termId: Types.ObjectId;
  termLabel: string;
  authorId?: Types.ObjectId;
  status: ReviewStatus;
  moderation?: { reason: string; action: string; by: Types.ObjectId; at: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<ProfessorReviewFields>({
  _id: { type: String, required: true },
  professorId: { type: String, required: true, ref: "professors" },
  professorName: { type: String, required: true },
  courseId: { type: Schema.Types.ObjectId, required: true, ref: "courses" },
  courseCode: { type: String, required: true },
  courseTitle: { type: String, required: true },
  termId: { type: Schema.Types.ObjectId, required: true, ref: "terms" },
  termLabel: { type: String, required: true },
  authorId: { type: Schema.Types.ObjectId, ref: "users" },
  attendance: { type: String, enum: Object.keys(ATTENDANCE_OPTIONS), required: true },
  lectureScore: { type: Number, min: 1, max: 5, default: null },
  teachingTags: [{ type: String, enum: TEACHING_TAGS }],
  assessmentTags: [{ type: String, enum: ASSESSMENT_TAGS }],
  comment: { type: String, maxlength: 1000, default: "" },
  status: { type: String, enum: ["published", "hidden", "deleted"], default: "published", required: true },
  moderation: [new Schema({
    reason: { type: String, required: true },
    action: { type: String, enum: ["hide", "restore", "dismiss"], required: true },
    by: { type: Schema.Types.ObjectId, ref: "users", required: true },
    at: { type: Date, required: true },
  }, { _id: false })],
}, { timestamps: true, collection: "professor_reviews" });

reviewSchema.index({ authorId: 1, professorId: 1, courseId: 1 }, {
  unique: true, partialFilterExpression: { authorId: { $type: "objectId" } },
});
reviewSchema.index({ status: 1, professorId: 1, courseId: 1, termId: 1, createdAt: -1 });

export const ProfessorReview = (mongoose.models.professor_reviews as mongoose.Model<ProfessorReviewFields> | undefined)
  ?? mongoose.model<ProfessorReviewFields>("professor_reviews", reviewSchema);
