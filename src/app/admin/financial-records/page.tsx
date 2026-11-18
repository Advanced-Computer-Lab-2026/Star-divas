import type { Metadata } from "next";
import ExtraHoursFinancialRecordsPage from "@/components/financial-records/extraHoursFinancialRecordsPage";

export const metadata: Metadata = { title: "Extra-hours financial records" };

export default function AdministratorFinancialRecordsPage() {
  return <ExtraHoursFinancialRecordsPage canReverseDirectly />;
}
