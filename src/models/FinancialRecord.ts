import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  CURRENCIES, FINANCIAL_RECORD_STATUSES, FINANCIAL_RECORD_TYPES,
  FORMAT_PATTERNS, SETTLEMENT_OPTIONS,
} from "@/constants";
import { normalizeWalletAmount } from "@/utils/wallet.utils";

const financialRecordSchema = new Schema({
  studentId: { type: String, required: true, trim: true, match: FORMAT_PATTERNS.STUDENT_ID },
  extraHoursRequestId: { type: Schema.Types.ObjectId, ref: "extra_hours_requests", default: null },
  term: { type: Schema.Types.ObjectId, ref: "terms", default: null },
  recordType: { type: String, enum: FINANCIAL_RECORD_TYPES, required: true },
  amount: {
    type: Number, required: true, min: 0.01,
    validate: { validator: (value: number) => normalizeWalletAmount(value) !== null, message: "Use a valid EGP amount with at most two decimal places." },
  },
  currency: { type: String, enum: CURRENCIES, required: true, default: "EGP" },
  settlementOption: { type: String, enum: SETTLEMENT_OPTIONS, required: true },
  status: { type: String, enum: FINANCIAL_RECORD_STATUSES, required: true },
  referenceNumber: { type: String, required: true, trim: true },
  installmentPeriod: { type: String, default: null },
  installmentId: { type: Schema.Types.ObjectId, ref: "university_installments", default: null },
  installmentDueAt: { type: Date, default: null },
  installmentVersion: { type: Number, min: 0, default: null },
  confirmedAt: { type: Date, default: null },
  resultingWalletBalance: {
    type: Number, default: null, min: 0,
    validate: { validator: (value: number | null) => value == null || normalizeWalletAmount(value) !== null, message: "Use a valid EGP balance with at most two decimal places." },
  },
  reversalReason: { type: String, default: null },
  reversedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  reversedAt: { type: Date, default: null },
  receiptUrl: { type: String, default: null },
}, {
  collection: "financial_records", timestamps: true,
  // A wallet read must not create collections or indexes on the shared database.
  autoCreate: false, autoIndex: false,
});

financialRecordSchema.index({ referenceNumber: 1 }, { unique: true });
financialRecordSchema.index({ studentId: 1, settlementOption: 1, createdAt: -1, _id: -1 });
financialRecordSchema.index({ extraHoursRequestId: 1, createdAt: -1, _id: -1 });

export type FinancialRecordDocument = InferSchemaType<typeof financialRecordSchema>;
export const FinancialRecord: Model<FinancialRecordDocument> =
  (mongoose.models.financial_records as Model<FinancialRecordDocument> | undefined)
  ?? mongoose.model<FinancialRecordDocument>("financial_records", financialRecordSchema);
