import { USER_ROLES } from "@/constants";
import type {
  NotificationActor, NotificationCursor, NotificationFeed, NotificationItem, NotificationQuery,
  NotificationReadResult, NotificationRecord, NotificationRepositoryPort,
} from "@/types/notification.types";
import { safeNotificationActionUrl } from "@/utils/notification.utils";

export class NotificationAuthenticationError extends Error {}
export class NotificationNotFoundError extends Error {}
export class NotificationCursorError extends Error {}

function requireActor(actor: NotificationActor | null): NotificationActor {
  if (!actor || actor.accountStatus !== "active" || !USER_ROLES.includes(actor.role) ||
    !/^[a-f0-9]{24}$/i.test(actor.userId)) {
    throw new NotificationAuthenticationError("Sign in to view your notifications.");
  }
  return actor;
}

function toItem(record: NotificationRecord, actor: NotificationActor): NotificationItem {
  return {
    id: record.id, title: record.title, message: record.message, category: record.category,
    actionUrl: safeNotificationActionUrl(record.actionUrl, actor.role),
    isRead: record.isRead, createdAt: record.createdAt.toISOString(),
    readAt: record.readAt?.toISOString() ?? null,
  };
}

export class NotificationService {
  constructor(private readonly repository: NotificationRepositoryPort) {}

  async listOwn(actor: NotificationActor | null, query: NotificationQuery): Promise<NotificationFeed> {
    const viewer = requireActor(actor);
    if (query.cursor && (query.cursor.recipientId !== viewer.userId ||
      query.cursor.status !== query.status || query.cursor.category !== (query.category ?? null))) {
      throw new NotificationCursorError("Refresh notifications after changing accounts or filters.");
    }
    const [records, unreadCount] = await Promise.all([
      this.repository.findPage(viewer.userId, query),
      this.repository.countUnread(viewer.userId),
    ]);
    const visible = records.slice(0, query.limit);
    const last = visible.at(-1);
    const cursor: NotificationCursor | null = records.length > query.limit && last ? {
      version: 1, recipientId: viewer.userId, createdAt: last.createdAt.toISOString(), id: last.id,
      status: query.status, category: query.category ?? null,
    } : null;
    return {
      items: visible.map(record => toItem(record, viewer)),
      nextCursor: cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : null,
      unreadCount,
    };
  }

  async markOwnRead(actor: NotificationActor | null, id: string, now = new Date()): Promise<NotificationReadResult> {
    const viewer = requireActor(actor);
    const record = await this.repository.markRead(viewer.userId, id, now);
    if (!record) throw new NotificationNotFoundError("Notification not found.");
    return { item: toItem(record, viewer), unreadCount: await this.repository.countUnread(viewer.userId) };
  }
}
