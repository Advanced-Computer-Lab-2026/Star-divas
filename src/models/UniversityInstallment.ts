import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { FORMAT_PATTERNS } from "@/constants";

const schema = new Schema({
  label: { type: String, required: true, trim: true, maxlength: 160 },
  dueAt: { type: Date, required: true },
  studentIds: { type: [{ type: String, match: FORMAT_PATTERNS.STUDENT_ID }], required: true },
  active: { type: Boolean, required: true, default: true },
  version: { type: Number, required: true, min: 0, default: 0, validate: Number.isSafeInteger },
  fixtureTag: { type: String, default: null },
}, { collection: "university_installments", timestamps: true, autoCreate: false, autoIndex: false });
schema.index({ studentIds: 1, active: 1, dueAt: 1, _id: 1 });
export type UniversityInstallmentDocument = InferSchemaType<typeof schema>;
export const UniversityInstallment: Model<UniversityInstallmentDocument> =
  (mongoose.models.university_installments as Model<UniversityInstallmentDocument> | undefined) ?? mongoose.model<UniversityInstallmentDocument>("university_installments", schema);
