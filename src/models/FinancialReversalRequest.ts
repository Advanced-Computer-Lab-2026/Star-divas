import "server-only";
import mongoose, { Schema } from "mongoose";
import { FINANCIAL_REVERSAL_REQUEST_STATUSES } from "@/constants/financialReversals";

const schema = new Schema({
  financialRecordId: { type: Schema.Types.ObjectId, ref: "financial_records", required: true },
  extraHoursRequestId: { type: Schema.Types.ObjectId, ref: "extra_hours_requests", required: true },
  studentId: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  action: { type: String, enum: ["refund", "cancel"], required: true },
  amount: { type: Number, min: 0.01, required: true },
  referenceNumber: { type: String, required: true },
  settlementOption: { type: String, enum: ["wallet", "gateway", "installment"], required: true },
  reason: { type: String, trim: true, maxlength: 1000, required: true },
  requestedBy: { type: Schema.Types.ObjectId, ref: "users", required: true },
  requestedByName: { type: String, required: true },
  requestedByRole: { type: String, enum: ["advisor", "advisingStudent"], required: true },
  status: { type: String, enum: FINANCIAL_REVERSAL_REQUEST_STATUSES, default: "pending", required: true },
  responseNote: { type: String, trim: true, maxlength: 1000, default: null },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  resolvedByName: { type: String, default: null },
  resolvedAt: { type: Date, default: null },
}, { collection: "financial_reversal_requests", timestamps: true });

schema.index({ financialRecordId: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
schema.index({ studentId: 1, createdAt: -1, _id: -1 });
schema.index({ status: 1, createdAt: -1, _id: -1 });

type Fields = mongoose.InferSchemaType<typeof schema>;
export const FinancialReversalRequest: mongoose.Model<Fields> =
  (mongoose.models.financial_reversal_requests as mongoose.Model<Fields> | undefined)
  ?? mongoose.model<Fields>("financial_reversal_requests", schema);
