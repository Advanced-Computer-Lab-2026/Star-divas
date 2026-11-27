import Link from "next/link";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { formatCairoDateTime } from "@/utils/format.utils";
import { NOTIFICATION_CATEGORY_LABELS } from "@/constants";
import type { NotificationItem } from "@/types/notification.types";
import { safeNotificationActionUrl } from "@/utils/notification.utils";


export default function NotificationList({ items, pendingId, onMarkRead }: {
  items: NotificationItem[];
  pendingId: string | null;
  onMarkRead: (item: NotificationItem) => void;
}) {
  return <ul className="divide-y divide-hairline rounded-md border border-hairline bg-canvas">
    {items.map(item => {
      const actionUrl = safeNotificationActionUrl(item.actionUrl);
      return <li key={item.id} className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted">{NOTIFICATION_CATEGORY_LABELS[item.category]}</span>
          {/* A softly glowing purple dot on the right marks unread items; read items show nothing. */}
          {!item.isRead && <span className="unread-dot mr-1 h-2.5 w-2.5 shrink-0 rounded-full bg-primary">
            <span className="sr-only">Unread</span>
          </span>}
        </div>
        <div className="space-y-2">
          <h3 className={`break-words text-title-md text-ink ${item.isRead ? "font-normal" : "font-semibold"}`}>{item.title}</h3>
          <p className="whitespace-pre-wrap break-words text-sm text-body">{item.message}</p>
          <time dateTime={item.createdAt} className="block text-sm text-muted">
            {formatCairoDateTime(item.createdAt)} · Cairo time
          </time>
        </div>
        {(!item.isRead || actionUrl) && <div className="flex flex-wrap gap-2">
          {!item.isRead && <SecondaryButton size="sm" disabled={pendingId !== null}
            aria-label={`Mark as read: ${item.title}`} onClick={() => onMarkRead(item)}>
            {pendingId === item.id ? "Saving…" : "Mark as read"}
          </SecondaryButton>}
          {actionUrl && <Link href={actionUrl} prefetch={false}
            aria-label={`View details: ${item.title}`} className={secondaryButtonClasses({ size: "sm" })}>
            View details
          </Link>}
        </div>}
      </li>;
    })}
  </ul>;
}
