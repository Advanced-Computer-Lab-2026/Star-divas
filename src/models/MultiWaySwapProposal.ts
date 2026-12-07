import "server-only";
import mongoose, { Schema } from "mongoose";
import { FORMAT_PATTERNS } from "@/constants";
import { MULTI_WAY_SWAP_STATUSES } from "@/constants/multiWaySwap";

const participant = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  requestId: { type: Schema.Types.ObjectId, ref: "schedule_swap_requests", required: true },
  scheduleId: { type: Schema.Types.ObjectId, ref: "schedules", required: true },
  scheduleVersion: { type: Number, required: true, min: 1 },
  fromGroup: { type: Number, required: true, min: 1 },
  toGroup: { type: Number, required: true, min: 1 },
}, { _id: false });
const schema = new Schema({
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  cycleKey: { type: String, required: true },
  participants: { type: [participant], required: true, validate: {
    validator: (items: Array<{ studentId: string; fromGroup: number; toGroup: number }>) => items.length === 3
      && new Set(items.map(item => item.studentId)).size === 3
      && new Set(items.map(item => item.fromGroup)).size === 3
      && items.every((item, index) => item.toGroup === items[(index + 1) % 3].fromGroup),
    message: "A proposal must contain three distinct students in a three-group cycle.",
  } },
  confirmations: { type: [String], default: [] },
  status: { type: String, enum: MULTI_WAY_SWAP_STATUSES, required: true },
  version: { type: Number, required: true, min: 1, default: 1 },
  createdAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
}, { collection: "multi_way_swap_proposals", timestamps: { createdAt: false, updatedAt: true } });
schema.index({ cycleKey: 1 }, { unique: true });
schema.index({ "participants.studentId": 1, term: 1, createdAt: -1 });
schema.index({ term: 1, status: 1 });
export const MultiWaySwapProposal = mongoose.models.multi_way_swap_proposals
  ?? mongoose.model("multi_way_swap_proposals", schema);
