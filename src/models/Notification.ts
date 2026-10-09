import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { NOTIFICATION_CATEGORIES, USER_ROLES } from "@/constants";

const notificationSchema = new Schema({
  recipientId: { type: Schema.Types.ObjectId, ref: "users", required: true, immutable: true },
  recipientEmail: { type: String, required: true },
  recipientRole: { type: String, enum: USER_ROLES, required: true },
  eventKey: { type: String, maxlength: 200, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 4000 },
  category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
  relatedEntity: {
    type: new Schema({
      entityType: { type: String, required: true, maxlength: 64 },
      entityId: { type: Schema.Types.ObjectId, required: true },
    }, { _id: false }),
    default: undefined,
  },
  actionUrl: { type: String, default: null, maxlength: 1024 },
  isRead: { type: Boolean, required: true, default: false },
  readAt: { type: Date, default: null },
}, { collection: "notifications", timestamps: true });

notificationSchema.index({ recipientId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipientId: 1, category: 1, createdAt: -1, _id: -1 });
// Existing records without an event key remain readable and do not collide.
notificationSchema.index({ recipientId: 1, eventKey: 1 }, {
  unique: true, partialFilterExpression: { eventKey: { $type: "string" } },
});

export type NotificationDocument = InferSchemaType<typeof notificationSchema>;
export const Notification: Model<NotificationDocument> =
  (mongoose.models.notifications as Model<NotificationDocument> | undefined)
  ?? mongoose.model<NotificationDocument>("notifications", notificationSchema);
