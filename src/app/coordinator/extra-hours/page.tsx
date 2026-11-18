import type { Metadata } from "next";
import ExtraHoursRequestsPage from "@/components/extra-hours/extraHoursRequestsPage";

export const metadata: Metadata = { title: "Extra-hours requests" };

export default function CoordinatorExtraHoursPage() {
  return <ExtraHoursRequestsPage />;
}
