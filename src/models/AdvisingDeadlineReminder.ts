import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ADVISING_REMINDER_EMAIL_STATUSES, ADVISING_REMINDER_STAGE_DAYS } from "@/constants";

/**
 * Requirement 121: one row per recipient, term, deadline date and reminder
 * stage, so each reminder (and its email) is sent at most once.
 */
const advisingDeadlineReminderSchema = new Schema({
  recipientId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  recipientRole: { type: String, enum: ["advisor", "coordinator"], required: true, immutable: true },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true, immutable: true },
  deadline: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, immutable: true },
  stage: { type: Number, enum: ADVISING_REMINDER_STAGE_DAYS, required: true, immutable: true },
  openCount: { type: Number, min: 0, required: true },
  notificationId: { type: Schema.Types.ObjectId, ref: "notifications", required: true },
  emailStatus: { type: String, enum: ADVISING_REMINDER_EMAIL_STATUSES, required: true },
  emailAttempts: { type: Number, min: 0, default: 0 },
  emailMessageId: { type: String, default: null },
  emailError: { type: String, default: null, maxlength: 500 },
  emailedAt: { type: Date, default: null },
}, { collection: "advising_deadline_reminders", timestamps: true });

advisingDeadlineReminderSchema.index({ recipientId: 1, term: 1, deadline: 1, stage: 1 }, { unique: true });

export type AdvisingDeadlineReminderDocument = InferSchemaType<typeof advisingDeadlineReminderSchema>;
export const AdvisingDeadlineReminder: Model<AdvisingDeadlineReminderDocument> =
  (mongoose.models.advising_deadline_reminders as Model<AdvisingDeadlineReminderDocument> | undefined)
  ?? mongoose.model<AdvisingDeadlineReminderDocument>("advising_deadline_reminders", advisingDeadlineReminderSchema);
