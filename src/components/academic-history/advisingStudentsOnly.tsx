import Link from "next/link";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import Alert from "@/components/ui/alert";
import { secondaryButtonClasses } from "@/components/ui/secondaryButton";

/** Gate for signed-in users whose role cannot open an advising-student academics page. */
export default function AdvisingStudentsOnly({
  title,
  message,
  showScheduleLink,
}: {
  title: string;
  message: string;
  showScheduleLink: boolean;
}) {
  return (
    <PageShell>
      <PageHeader kicker="My academics" title={title} />
      <section className="py-section">
        <Alert tone="info">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p>{message}</p>
            {showScheduleLink ? (
              <Link
                href="/student/schedule"
                className={secondaryButtonClasses({ size: "sm" })}
              >
                View my schedule
              </Link>
            ) : null}
          </div>
        </Alert>
      </section>
    </PageShell>
  );
}
