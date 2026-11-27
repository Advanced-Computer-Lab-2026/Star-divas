"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SecondaryButton from "@/components/ui/secondaryButton";
import AcademicTermDialog from "@/components/admin/academicTermDialog";
import { formatCairoDate } from "@/utils/format.utils";
import type { AcademicTerm } from "@/types/term.types";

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
  return formatCairoDate(`${value}T00:00:00.000Z`);
}

export default function AcademicTermsPage() {
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [dialogTerm, setDialogTerm] = useState<AcademicTerm | "create" | null>(
    null
  );
  const [reloadToken, setReloadToken] = useState(0);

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
  }, [reloadToken]);

  function handleRetry() {
    setLoadError("");
    setIsLoading(true);
    setReloadToken((token) => token + 1);
  }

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
          className="mb-6"
          title="Academic terms"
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
          <h2 id="term-list-heading" className="sr-only">Existing terms</h2>

          {loadError ? (
            <Alert tone="error" title="Unable to load terms">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span>{loadError}</span>
                <SecondaryButton size="sm" onClick={handleRetry}>
                  Retry
                </SecondaryButton>
              </div>
            </Alert>
          ) : isLoading ? (
            <Alert tone="neutral">Loading academic terms…</Alert>
          ) : terms.length === 0 ? (
            <EmptyState title="No academic terms yet">
              Create the first term to make it available to the rest of the system.
            </EmptyState>
          ) : (
            <div role="region" aria-label="Academic terms" tabIndex={0} className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <caption className="sr-only">Academic terms and their dates. Advising and swap deadlines stay open through the selected day in Cairo.</caption>
                <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
                  <tr>
                    {["Term", "Term dates", "Teaching", "Advising deadline", "Swap deadline", ""].map((heading, index) => (
                      <th key={heading || index} scope="col" className="whitespace-nowrap px-3 py-3">{heading || <span className="sr-only">Actions</span>}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {terms.map((term) => (
                    <tr key={term.id} className="transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover">
                      <th scope="row" className="whitespace-nowrap px-3 py-3.5 font-semibold text-ink">{term.season} {term.academicYear}</th>
                      <td className="whitespace-nowrap px-3 py-3.5 text-body tabular-nums">{displayDate(term.termStart)} – {displayDate(term.termEnd)}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-body tabular-nums">{displayDate(term.teachingStart)} – {displayDate(term.teachingEnd)}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-body tabular-nums">{displayDate(term.advisingDeadline)}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-body tabular-nums">{displayDate(term.swapDeadline)}</td>
                      <td className="px-3 py-3.5 text-right">
                        <SecondaryButton
                          size="sm"
                          onClick={() => {
                            setSuccessMessage("");
                            setDialogTerm(term);
                          }}
                          className="whitespace-nowrap"
                          aria-label={`Edit dates for ${term.season} ${term.academicYear}`}
                        >
                          Edit
                        </SecondaryButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
