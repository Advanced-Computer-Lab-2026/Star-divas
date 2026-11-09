import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { CALENDAR_PROVIDERS } from "@/constants";

/**
 * Requirement 116: one OAuth calendar connection per student and provider.
 * Only an AES-GCM encrypted refresh token is stored; never a calendar password.
 */
const calendarConnectionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  provider: { type: String, enum: CALENDAR_PROVIDERS, required: true, immutable: true },
  encryptedRefreshToken: { type: String, required: true },
  syncedEventIds: { type: [String], default: [] },
  syncedTermId: { type: Schema.Types.ObjectId, ref: "terms", default: null },
  syncedScheduleVersion: { type: Number, min: 1, default: null },
  lastSyncedAt: { type: Date, default: null },
  connectedAt: { type: Date, required: true },
}, { collection: "calendar_connections", timestamps: true });

calendarConnectionSchema.index({ userId: 1, provider: 1 }, { unique: true });

export type CalendarConnectionDocument = InferSchemaType<typeof calendarConnectionSchema>;
export const CalendarConnection: Model<CalendarConnectionDocument> =
  (mongoose.models.calendar_connections as Model<CalendarConnectionDocument> | undefined)
  ?? mongoose.model<CalendarConnectionDocument>("calendar_connections", calendarConnectionSchema);
