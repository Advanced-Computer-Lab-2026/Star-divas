import "server-only";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Notification, type NotificationDocument } from "@/models/Notification";
import { User } from "@/models/User";
import type {
  NotificationPublishInput, NotificationQuery, NotificationRecipient,
  NotificationRecord, NotificationRepositoryPort,
} from "@/types/notification.types";

const projection = "_id recipientId title message category actionUrl isRead createdAt readAt";
type StoredNotification = Pick<NotificationDocument,
  "recipientId" | "title" | "message" | "category" | "actionUrl" | "isRead" | "createdAt" | "readAt"
> & { _id: Types.ObjectId };

function toRecord(record: StoredNotification): NotificationRecord {
  return {
    id: String(record._id), recipientId: String(record.recipientId),
    title: record.title, message: record.message, category: record.category,
    actionUrl: record.actionUrl ?? null, isRead: record.isRead,
    createdAt: record.createdAt, readAt: record.readAt ?? null,
  };
}

export class NotificationRepository implements NotificationRepositoryPort {
  /** Provision before starting domain transactions, never inside one. */
  async preparePublication(): Promise<void> {
    await connectToDatabase();
    await Notification.init();
  }

  async findPage(recipientId: string, query: NotificationQuery): Promise<NotificationRecord[]> {
    await connectToDatabase();
    const cursor = query.cursor;
    const records = await Notification.find({
      recipientId: new Types.ObjectId(recipientId),
      ...(query.status !== "all" ? { isRead: query.status === "read" } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(cursor ? { $or: [
        { createdAt: { $lt: new Date(cursor.createdAt) } },
        { createdAt: new Date(cursor.createdAt), _id: { $lt: new Types.ObjectId(cursor.id) } },
      ] } : {}),
    }).select(projection).sort({ createdAt: -1, _id: -1 }).limit(query.limit + 1).lean().exec();
    return records.map(toRecord);
  }

  async countUnread(recipientId: string): Promise<number> {
    await connectToDatabase();
    return Notification.countDocuments({ recipientId: new Types.ObjectId(recipientId), isRead: false }).exec();
  }

  async markRead(recipientId: string, id: string, now: Date): Promise<NotificationRecord | null> {
    await connectToDatabase();
    const ownerFilter = { _id: new Types.ObjectId(id), recipientId: new Types.ObjectId(recipientId) };
    // Only the first successful transition writes readAt; concurrent/repeated requests preserve it.
    const updated = await Notification.findOneAndUpdate(
      { ...ownerFilter, isRead: false }, { $set: { isRead: true, readAt: now } },
      { returnDocument: "after", runValidators: true },
    ).select(projection).lean().exec();
    const record = updated ?? await Notification.findOne(ownerFilter).select(projection).lean().exec();
    return record ? toRecord(record) : null;
  }

  async findRecipient(id: string): Promise<NotificationRecipient | null> {
    await connectToDatabase();
    const user = await User.findById(id).select("_id email role").lean().exec();
    return user ? { id: String(user._id), email: user.email, role: user.role } : null;
  }

  async publishOnce(input: NotificationPublishInput, recipient: NotificationRecipient, session?: ClientSession): Promise<NotificationRecord> {
    await connectToDatabase();
    // Wait for declared indexes before relying on the event-key uniqueness constraint.
    if (!session) await this.preparePublication();
    const filter = { recipientId: new Types.ObjectId(recipient.id), eventKey: input.eventKey };
    const now = new Date();
    try {
      const record = await Notification.findOneAndUpdate(filter, { $setOnInsert: {
        ...input, ...filter, recipientEmail: recipient.email, recipientRole: recipient.role,
        isRead: false, readAt: null, createdAt: now, updatedAt: now,
      } }, { upsert: true, returnDocument: "after", runValidators: true, timestamps: false, session })
        .select(projection).lean().exec();
      if (!record) throw new Error("Notification publication returned no record.");
      return toRecord(record);
    } catch (error) {
      // Two deliveries of one event may race; the winning record is the same result.
      // A transaction error must propagate so the domain change also rolls back.
      if (!session && error && typeof error === "object" && "code" in error && error.code === 11000) {
        const existing = await Notification.findOne(filter).select(projection).lean().exec();
        if (existing) return toRecord(existing);
      }
      throw error;
    }
  }
}

export const notificationRepository = new NotificationRepository();
