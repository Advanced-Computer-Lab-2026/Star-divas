import type { Metadata } from "next";
import NotificationsView from "@/components/notifications/notificationsView";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <NotificationsView />;
}
