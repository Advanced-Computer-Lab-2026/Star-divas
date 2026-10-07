import mongoose, { Schema } from "mongoose";

function workflowModel(name: string, collection: string, definition: Record<string, unknown>) {
  const schema = new Schema(definition as mongoose.SchemaDefinition, { collection, strict: false, timestamps: true });
  return mongoose.models[name] ?? mongoose.model(name, schema);
}

export const ScheduleModel = workflowModel("Schedule", "schedules", {
  studentId: { type: String, required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  validationStatus: Schema.Types.Mixed,
});

export const SwapRequestModel = workflowModel("ScheduleSwapRequest", "scheduleSwapRequests", {
  requesterStudentId: { type: String, required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  expiresAt: Date,
  submittedAt: Date,
  completedAt: Date,
});

export const SlotChangeRequestModel = workflowModel("SlotChangeRequest", "slotChangeRequests", {
  studentId: { type: String, required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  submittedAt: Date,
  resolvedAt: Date,
});

export const MandatoryRemovalRequestModel = workflowModel("MandatoryCourseRemovalRequest", "mandatoryCourseRemovalRequests", {
  studentId: { type: String, required: true },
  academicYear: String,
  season: String,
  status: { type: String, required: true },
  submittedAt: Date,
  resolvedAt: Date,
});

export const ExtraHoursRequestModel = workflowModel("ExtraHoursRequest", "extraHoursRequests", {
  studentId: { type: String, required: true },
  academicYear: String,
  season: String,
  coordinatorDecision: String,
  settlementStatus: String,
  submittedAt: Date,
  resolvedAt: Date,
});

export const TermModel = workflowModel("Term", "terms", {
  academicYear: { type: String, required: true },
  season: { type: String, required: true },
  termStart: String,
  termEnd: String,
});