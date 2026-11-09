import "server-only";
import mongoose, { Schema } from "mongoose";
import { FORMAT_PATTERNS, SLOT_CHANGE_REQUEST_STATUSES, SLOT_TYPES, TERM_SEASONS } from "@/constants";

const schema = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  advisorId: { type: Schema.Types.ObjectId, ref: "users", default: null },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  academicYear: { type: String, required: true },
  season: { type: String, enum: TERM_SEASONS, required: true },
  courseOfferingId: { type: Schema.Types.ObjectId, ref: "course_offerings", required: true },
  courseId: { type: Schema.Types.ObjectId, ref: "courses", required: true },
  courseCode: { type: String, required: true },
  componentType: { type: String, enum: SLOT_TYPES, required: true },
  currentSlotId: { type: String, required: true },
  preferenceNote: { type: String, default: "", maxlength: 1000 },
  status: { type: String, enum: SLOT_CHANGE_REQUEST_STATUSES, required: true },
  approvedSlotId: { type: String, default: null },
  responseNote: { type: String, default: null, maxlength: 1000 },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "users", default: null },
  submittedAt: { type: Date, required: true },
  resolvedAt: { type: Date, default: null },
}, { collection: "slot_change_requests", timestamps: true });
schema.index({ studentId: 1, term: 1, courseCode: 1, currentSlotId: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
schema.index({ term: 1, status: 1, submittedAt: -1, _id: -1 });
schema.index({ advisorId: 1, submittedAt: -1 });
export const SlotChangeRequest = mongoose.models.slot_change_requests
  ?? mongoose.model("slot_change_requests", schema);
