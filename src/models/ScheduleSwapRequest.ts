import "server-only";
import mongoose, { Schema } from "mongoose";
import { FORMAT_PATTERNS, SWAP_REQUEST_STATUSES, TERM_SEASONS } from "@/constants";

const schema = new Schema({
  requesterStudentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  requesterScheduleId: { type: Schema.Types.ObjectId, ref: "schedules", required: true },
  academicYear: { type: String, required: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  season: { type: String, enum: TERM_SEASONS, required: true },
  currentGroup: { type: Number, required: true, min: 1 },
  desiredGroups: { type: [Number], required: true },
  registeredCourseCodes: { type: [String], required: true },
  status: { type: String, enum: SWAP_REQUEST_STATUSES, required: true },
  matchedWithStudentId: { type: String, default: null },
  matchedScheduleId: { type: Schema.Types.ObjectId, ref: "schedules", default: null },
  matchedGroup: { type: Number, default: null },
  completedAt: { type: Date, default: null },
  submittedAt: { type: Date, required: true },
}, { collection: "schedule_swap_requests", timestamps: true });
schema.index({ requesterStudentId: 1, term: 1 }, { unique: true, partialFilterExpression: { status: "open" } });
schema.index({ term: 1, status: 1, desiredGroups: 1 });
schema.index({ matchedWithStudentId: 1, term: 1, submittedAt: -1 });
export const ScheduleSwapRequest = mongoose.models.schedule_swap_requests
  ?? mongoose.model("schedule_swap_requests", schema);
