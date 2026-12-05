import mongoose, { Schema, type Model, type Types } from "mongoose";
import { ADVISING_CHAT_MAX_LENGTH, type ChatSenderRole } from "@/types/advisingChat.types";

type Message = {
  studentUserId: Types.ObjectId;
  termId: Types.ObjectId;
  advisorId: Types.ObjectId;
  assignmentStartedAt: Date | null;
  senderId: Types.ObjectId;
  senderName: string;
  senderRole: ChatSenderRole;
  text: string;
  createdAt: Date;
};

const userId = { type: Schema.Types.ObjectId, ref: "users", required: true } as const;
const AdvisingMessageSchema = new Schema<Message>({
  studentUserId: userId,
  termId: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  advisorId: userId,
  assignmentStartedAt: { type: Date, default: null },
  senderId: userId,
  senderName: { type: String, required: true },
  senderRole: { type: String, enum: ["advisingStudent", "advisor"], required: true },
  text: { type: String, required: true, trim: true, maxlength: ADVISING_CHAT_MAX_LENGTH },
  createdAt: { type: Date, required: true },
}, { collection: "advising_messages", autoCreate: false, autoIndex: false, versionKey: false });

AdvisingMessageSchema.index({ studentUserId: 1, termId: 1, createdAt: -1, _id: -1 });
AdvisingMessageSchema.index({
  studentUserId: 1, termId: 1, advisorId: 1, assignmentStartedAt: 1, createdAt: -1, _id: -1,
});

export const AdvisingMessage: Model<Message> = (mongoose.models.advising_messages as Model<Message> | undefined)
  ?? mongoose.model<Message>("advising_messages", AdvisingMessageSchema);
