import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { OFFICE_HOURS_SLOT_STATUSES } from "@/constants/officeHours";

const schema = new Schema({
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  termId: { type: Schema.Types.ObjectId, ref: "terms", required: true, immutable: true },
  startAt: { type: Date, required: true, immutable: true },
  endAt: { type: Date, required: true, immutable: true },
  status: { type: String, enum: OFFICE_HOURS_SLOT_STATUSES, required: true, default: "open" },
  appointmentId: { type: Schema.Types.ObjectId, ref: "advising_appointments", default: null },
}, { collection: "advisor_availability", timestamps: true });

schema.index({ advisorId: 1, startAt: 1 }, { name: "office_hours_advisor_start", unique: true });
schema.index({ advisorId: 1, termId: 1, startAt: 1 });

export type AdvisorAvailabilityDocument = InferSchemaType<typeof schema>;
export const AdvisorAvailability = (mongoose.models.advisor_availability as Model<AdvisorAvailabilityDocument> | undefined)
  ?? mongoose.model<AdvisorAvailabilityDocument>("advisor_availability", schema);
