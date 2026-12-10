import mongoose, { Schema, type Types } from "mongoose";
import { REPORT_REASONS, type ReportReason } from "@/types/professorReview.types";

interface ReviewReportFields {
  _id: string;
  reviewId: string;
  reporterId: Types.ObjectId;
  reason: ReportReason;
  status: "pending" | "resolved";
  createdAt: Date;
  updatedAt: Date;
}

const reportSchema = new Schema<ReviewReportFields>({
  _id: { type: String, required: true },
  reviewId: { type: String, ref: "professor_reviews", required: true },
  reporterId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  reason: { type: String, enum: REPORT_REASONS, required: true },
  status: { type: String, enum: ["pending", "resolved"], default: "pending", required: true },
}, { timestamps: true, collection: "professor_review_reports" });

reportSchema.index({ reviewId: 1, reporterId: 1 }, { unique: true });
reportSchema.index({ status: 1, reviewId: 1 });

export const ProfessorReviewReport = (mongoose.models.professor_review_reports as mongoose.Model<ReviewReportFields> | undefined)
  ?? mongoose.model<ReviewReportFields>("professor_review_reports", reportSchema);
