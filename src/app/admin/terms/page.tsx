"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import SecondaryButton from "@/components/ui/secondaryButton";
import AcademicTermDialog from "@/components/admin/academicTermDialog";
import type { AcademicTerm } from "@/types/term.types";

const DATE_FIELDS = [
  { key: "termStart", label: "Term starts" },
  { key: "termEnd", label: "Term ends" },
  { key: "teachingStart", label: "Teaching starts" },
  { key: "teachingEnd", label: "Teaching ends" },
  { key: "advisingDeadline", label: "Advising deadline" },
  { key: "swapDeadline", label: "Whole-schedule-swap deadline" },
] as const;

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

function redirectIfUnauthenticated(status: number): boolean {
  if (status !== 401) return false;
  window.location.replace("/api/auth/logout");
  return true;
}

function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export default function AcademicTermsPage() {
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [dialogTerm, setDialogTerm] = useState<AcademicTerm | "create" | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;

    async function loadTerms() {
      try {
        const response = await fetch("/api/terms", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (redirectIfUnauthenticated(response.status)) return;
        const result: ApiResponse<AcademicTerm[]> | null = await response
          .json()
          .catch(() => null);
        if (!response.ok) {
          throw new Error(result?.error ?? "Unable to load academic terms");
        }
        if (!Array.isArray(result?.data)) {
          throw new Error("The server returned an invalid academic-term list");
        }
        if (!cancelled) setTerms(result.data);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load academic terms"
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadTerms();
    return () => {
      cancelled = true;
    };
  }, []);

  function saveTerm(term: AcademicTerm, mode: "create" | "edit") {
    setTerms((current) =>
      mode === "create"
        ? [term, ...current.filter((item) => item.id !== term.id)]
        : current.map((item) => (item.id === term.id ? term : item))
    );
    setSuccessMessage(
      `${term.season} ${term.academicYear} was ${mode === "create" ? "created" : "updated"}.`
    );
    setDialogTerm(null);
  }

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Administrator"
          title="Academic terms"
          description="Review academic term dates, create terms, or update an existing term. Advising and swap deadlines stay open through the selected day in Cairo."
          actions={
            <CreateSomethingButton
              label="Create term"
              onClick={() => {
                setSuccessMessage("");
                setDialogTerm("create");
              }}
            />
          }
        />

        {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

        <section aria-labelledby="term-list-heading" className="space-y-4">
          <SectionHeading
            id="term-list-heading"
            title="Existing terms"
            count={terms.length}
            description="Each term is identified by its academic year and season."
          />

          {loadError ? (
            <Alert tone="error" title="Unable to load terms">
              {loadError}
            </Alert>
          ) : isLoading ? (
            <Alert tone="neutral">Loading academic terms…</Alert>
          ) : terms.length === 0 ? (
            <EmptyState title="No academic terms yet">
              Create the first term to make it available to the rest of the system.
            </EmptyState>
          ) : (
            <ul className="space-y-4">
              {terms.map((term) => (
                <li
                  key={term.id}
                  className="rounded-md border border-hairline bg-canvas p-6"
                >
                  <div className="flex flex-col gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-title-md font-normal text-ink">
                        {term.season} {term.academicYear}
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        Academic term
                      </p>
                    </div>
                    <SecondaryButton
                      size="sm"
                      onClick={() => {
                        setSuccessMessage("");
                        setDialogTerm(term);
                      }}
                      aria-label={`Edit dates for ${term.season} ${term.academicYear}`}
                    >
                      Edit dates
                    </SecondaryButton>
                  </div>

                  <dl className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
                    {DATE_FIELDS.map(({ key, label }) => (
                      <div key={key}>
                        <dt className="text-caption text-muted">{label}</dt>
                        <dd className="mt-1 text-sm font-medium text-ink">
                          {displayDate(term[key])}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {dialogTerm ? (
        <AcademicTermDialog
          key={dialogTerm === "create" ? "create" : dialogTerm.id}
          term={dialogTerm === "create" ? null : dialogTerm}
          onClose={() => setDialogTerm(null)}
          onSaved={saveTerm}
        />
      ) : null}
    </PageShell>
  );
}
