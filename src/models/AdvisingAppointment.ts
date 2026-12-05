import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ADVISING_APPOINTMENT_STATUSES } from "@/constants/officeHours";

const schema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  termId: { type: Schema.Types.ObjectId, ref: "terms", required: true, immutable: true },
  slotId: { type: Schema.Types.ObjectId, ref: "advisor_availability", required: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  studentName: { type: String, required: true, immutable: true },
  advisorName: { type: String, required: true },
  status: { type: String, enum: ADVISING_APPOINTMENT_STATUSES, required: true, default: "booked" },
  version: { type: Number, min: 1, required: true, default: 1 },
}, { collection: "advising_appointments", timestamps: true });

schema.index({ studentId: 1, startAt: 1 }, {
  name: "office_hours_student_booked_start",
  unique: true,
  partialFilterExpression: { status: "booked" },
});
schema.index({ studentId: 1, startAt: -1, _id: -1 });
schema.index({ advisorId: 1, startAt: -1, _id: -1 });

export type AdvisingAppointmentDocument = InferSchemaType<typeof schema>;
export const AdvisingAppointment = (mongoose.models.advising_appointments as Model<AdvisingAppointmentDocument> | undefined)
  ?? mongoose.model<AdvisingAppointmentDocument>("advising_appointments", schema);
