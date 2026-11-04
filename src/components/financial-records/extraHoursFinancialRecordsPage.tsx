import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import ExtraHoursFinancialRecordList from "@/components/financial-records/extraHoursFinancialRecordList";

export default function ExtraHoursFinancialRecordsPage() {
  return <PageShell>
    <PageHeader
      kicker="Financial operations"
      title="Extra-hours financial records"
      description="Review payments and deferred charges linked to extra-hours requests."
    />
    <ExtraHoursFinancialRecordList />
  </PageShell>;
}
