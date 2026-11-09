import SlotChangeWorkspace from "@/components/student-schedule/slotChangeWorkspace";
export default async function Page({ searchParams }: { searchParams: Promise<{ term?: string }> }) {
  const { term } = await searchParams;
  return <SlotChangeWorkspace staff initialTerm={term} />;
}
