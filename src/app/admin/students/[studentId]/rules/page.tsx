import type { Metadata } from "next";
import AdvisingRulesScreen from "@/components/advising-rules/advisingRulesScreen";

export const metadata: Metadata = { title: "Advising rules" };

export default async function AdminAdvisingRulesPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  return (
    <AdvisingRulesScreen
      studentId={studentId}
      backHref={`/admin/students/${encodeURIComponent(studentId)}`}
    />
  );
}
