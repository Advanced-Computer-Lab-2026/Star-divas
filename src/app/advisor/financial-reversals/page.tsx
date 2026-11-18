import FinancialReversalRequests from "@/components/financial-records/financialReversalRequests";
export default async function AdvisorFinancialReversalsPage({ searchParams }: { searchParams: Promise<{ studentId?: string }> }) {
  const { studentId } = await searchParams;
  return <FinancialReversalRequests initialStudentId={studentId} />;
}
