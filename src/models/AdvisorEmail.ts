import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// Durable outbox: membership and its email are recorded in the same transaction.
const schema = new Schema({
  advisorId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  recipientEmail: { type: String, required: true },
  recipientName: { type: String, required: true },
  added: { type: Boolean, required: true },
  staffId: { type: Schema.Types.ObjectId, ref: "users", required: true },
  status: { type: String, enum: ["pending", "sending", "sent"], default: "pending", required: true },
  attempts: { type: Number, default: 0 },
  lockedAt: { type: Date, default: null },
  providerId: { type: String, default: null },
  lastError: { type: String, default: null },
}, { collection: "advisor_emails", timestamps: true });
schema.index({ status: 1, createdAt: 1 });
type AdvisorEmailRecord = InferSchemaType<typeof schema>;
export const AdvisorEmail: Model<AdvisorEmailRecord> = (mongoose.models.advisor_emails as Model<AdvisorEmailRecord> | undefined)
  ?? mongoose.model<AdvisorEmailRecord>("advisor_emails", schema, "advisor_emails");
