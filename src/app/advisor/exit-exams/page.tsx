import ExitExamWorkspace from "@/components/graduation/exitExamWorkspace";
export default async function Page({ searchParams }: { searchParams: Promise<{ studentId?: string }> }) {
  return <ExitExamWorkspace mode="advisor" initialStudent={(await searchParams).studentId} />;
}
