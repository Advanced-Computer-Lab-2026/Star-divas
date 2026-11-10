import GraduationPlanList from "@/components/graduation/graduationPlanList";
export default async function Page({ searchParams }: { searchParams: Promise<{ studentId?: string }> }) {
  return <GraduationPlanList mode="advisor" initialStudent={(await searchParams).studentId} />;
}
