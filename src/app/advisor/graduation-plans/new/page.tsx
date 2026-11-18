import GraduationPlanEditor from "@/components/graduation/graduationPlanEditor";
export default async function Page({ searchParams }: { searchParams: Promise<{ studentId?: string }> }) {
  return <GraduationPlanEditor initialStudent={(await searchParams).studentId} />;
}
