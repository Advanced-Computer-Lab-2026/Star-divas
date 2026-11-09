import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { SCHEDULE_ACTIVITY_ACTIONS, SCHEDULE_STATUSES, USER_ROLES } from "@/constants";

/**
 * Requirements 12 and 123–126: immutable schedule activity entries. Advisor
 * membership writers insert raw documents into the same collection, so the
 * schema is not strict and older shapes (`reason`, no version) stay readable.
 */
const scheduleActivitySchema = new Schema({
  studentId: { type: String, required: true, immutable: true },
  scheduleId: { type: Schema.Types.ObjectId, ref: "schedules", default: null, immutable: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", default: null, immutable: true },
  action: { type: String, enum: SCHEDULE_ACTIVITY_ACTIONS, required: true, immutable: true },
  scheduleVersion: { type: Number, min: 1, default: null, immutable: true },
  previousStatus: { type: String, enum: [...SCHEDULE_STATUSES, null], default: null, immutable: true },
  newStatus: { type: String, enum: [...SCHEDULE_STATUSES, null], default: null, immutable: true },
  staffId: { type: Schema.Types.ObjectId, ref: "users", default: null, immutable: true },
  staffName: { type: String, default: null, immutable: true },
  staffEmail: { type: String, default: null, immutable: true },
  staffRole: { type: String, enum: [...USER_ROLES, null], default: null, immutable: true },
  reopeningReason: { type: String, default: null, maxlength: 2000, immutable: true },
  timestamp: { type: Date, required: true, immutable: true },
}, { collection: "schedule_activity", strict: false, versionKey: false });

scheduleActivitySchema.index({ action: 1, timestamp: -1, _id: -1 });
scheduleActivitySchema.index({ studentId: 1, timestamp: -1, _id: -1 });

export type ScheduleActivityDocument = InferSchemaType<typeof scheduleActivitySchema>;
export const ScheduleActivity: Model<ScheduleActivityDocument> =
  (mongoose.models.schedule_activity as Model<ScheduleActivityDocument> | undefined)
  ?? mongoose.model<ScheduleActivityDocument>("schedule_activity", scheduleActivitySchema);
