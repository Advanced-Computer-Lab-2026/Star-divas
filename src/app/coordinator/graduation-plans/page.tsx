import GraduationPlanList from "@/components/graduation/graduationPlanList";
export default async function Page({ searchParams }: { searchParams: Promise<{ studentId?: string }> }) {
  return <GraduationPlanList mode="coordinator" initialStudent={(await searchParams).studentId} />;
}
