import type { Metadata } from "next";
import RemovalRequestsScreen from "@/components/advising-rules/removalRequestsScreen";

export const metadata: Metadata = { title: "Mandatory-course removals" };

export default function CoordinatorRemovalRequestsPage() {
  return <RemovalRequestsScreen />;
}
