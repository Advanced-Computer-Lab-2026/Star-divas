import GraduationPlanEditor from "@/components/graduation/graduationPlanEditor";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <GraduationPlanEditor id={(await params).id} studentView />;
}
