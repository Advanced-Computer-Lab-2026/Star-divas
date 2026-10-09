import type { AccountStatus, NotificationCategory, UserRole } from "@/constants";

export interface NotificationActor {
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationFeed {
  items: NotificationItem[];
  nextCursor: string | null;
  /** Total unread for this recipient, independent of the current filter. */
  unreadCount: number;
}

export interface NotificationReadResult {
  item: NotificationItem;
  unreadCount: number;
}

export type NotificationStatusFilter = "all" | "unread" | "read";

export interface NotificationCursor {
  version: 1;
  recipientId: string;
  createdAt: string;
  id: string;
  status: NotificationStatusFilter;
  category: NotificationCategory | null;
}

export interface NotificationQuery {
  limit: number;
  status: NotificationStatusFilter;
  category?: NotificationCategory;
  cursor?: NotificationCursor;
}

/** Persistence contracts, never returned directly as a browser response. */
export interface NotificationRecord extends Omit<NotificationItem, "createdAt" | "readAt"> {
  recipientId: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface NotificationRecipient {
  id: string;
  email: string;
  role: UserRole;
}

export interface NotificationPublishInput {
  recipientId: string;
  /** Stable domain-event key, reused on retries for this recipient. */
  eventKey: string;
  title: string;
  message: string;
  category: NotificationCategory;
  actionUrl?: string;
  relatedEntity?: { entityType: string; entityId: string };
}

export interface NotificationRepositoryPort {
  findPage(recipientId: string, query: NotificationQuery): Promise<NotificationRecord[]>;
  countUnread(recipientId: string): Promise<number>;
  markRead(recipientId: string, id: string, now: Date): Promise<NotificationRecord | null>;
  findRecipient(id: string): Promise<NotificationRecipient | null>;
  publishOnce(input: NotificationPublishInput, recipient: NotificationRecipient): Promise<NotificationRecord>;
}
