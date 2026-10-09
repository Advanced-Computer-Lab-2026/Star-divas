import type { Metadata } from "next";
import NotificationsView from "@/components/notifications/notificationsView";

export const metadata: Metadata = { title: "My Notifications" };

export default function NotificationsPage() {
  return <NotificationsView />;
}
