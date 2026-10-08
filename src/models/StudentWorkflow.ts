import mongoose, { Schema } from "mongoose";

function workflowModel(name: string, collection: string, definition: Record<string, unknown>) {
  const schema = new Schema(definition as mongoose.SchemaDefinition, { collection, strict: false, timestamps: true });
  return mongoose.models[name] ?? mongoose.model(name, schema);
}

export const ScheduleModel = workflowModel("StudentDirectorySchedule", "schedules", {
  studentId: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  validationStatus: Schema.Types.Mixed,
});

export const SwapRequestModel = workflowModel("StudentDirectorySwapRequest", "schedule_swap_requests", {
  requesterStudentId: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  expiresAt: Date,
  submittedAt: Date,
  completedAt: Date,
});

export const SlotChangeRequestModel = workflowModel("StudentDirectorySlotChangeRequest", "slot_change_requests", {
  studentId: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  submittedAt: Date,
  resolvedAt: Date,
});

export const ExtraHoursRequestModel = workflowModel("StudentDirectoryExtraHoursRequest", "extra_hours_requests", {
  studentId: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: String,
  season: String,
  coordinatorDecision: String,
  settlementStatus: String,
  submittedAt: Date,
  resolvedAt: Date,
});