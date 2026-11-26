import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  PROFILE_BIO_MAX, PROFILE_FREE_HOURS_MAX, PROFILE_PHOTO_MAX_CHARS, PROFILE_ROOM_MAX, TIMETABLE_DAYS,
} from "@/constants";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const freeHourSchema = new Schema({
  day: { type: String, enum: TIMETABLE_DAYS, required: true },
  start: { type: String, match: TIME, required: true },
  end: { type: String, match: TIME, required: true },
}, { _id: false });

/**
 * Self-edited profile card, kept apart from the shared `users` model on purpose.
 * One document per user; staff fields stay empty for students.
 */
const userProfileSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true, unique: true },
  bio: { type: String, trim: true, maxlength: PROFILE_BIO_MAX, default: "" },
  photo: { type: String, maxlength: PROFILE_PHOTO_MAX_CHARS, default: null },
  roomNumber: { type: String, trim: true, maxlength: PROFILE_ROOM_MAX, default: null },
  freeHours: {
    type: [freeHourSchema],
    default: [],
    validate: { validator: (value: unknown[]) => value.length <= PROFILE_FREE_HOURS_MAX, message: "Too many free-hour slots" },
  },
}, { collection: "user_profiles", timestamps: true });

export type UserProfileDocument = InferSchemaType<typeof userProfileSchema>;
export const UserProfile: Model<UserProfileDocument> =
  (mongoose.models.user_profiles as Model<UserProfileDocument> | undefined)
  ?? mongoose.model<UserProfileDocument>("user_profiles", userProfileSchema);
