import type { Metadata } from "next";
import ScheduleActivityPage from "@/components/schedule-activity/scheduleActivityPage";

export const metadata: Metadata = { title: "Schedule activity history" };

export default function CoordinatorScheduleActivityPage() {
  return <ScheduleActivityPage />;
}
