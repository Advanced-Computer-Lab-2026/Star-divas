"use client";

import { useEffect, useState, type FormEvent } from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import { TERM_SEASONS } from "@/constants";
import type { AcademicTerm, AcademicTermInput } from "@/types/term.types";
import {
  createTermSchema,
  updateTermDatesSchema,
} from "@/validators/term.validator";

const DATE_FIELDS = [
  { key: "termStart", label: "Term start date" },
  { key: "termEnd", label: "Term end date" },
  { key: "teachingStart", label: "Teaching start date" },
  { key: "teachingEnd", label: "Teaching end date" },
  { key: "advisingDeadline", label: "Advising deadline" },
  { key: "swapDeadline", label: "Normal-student whole-schedule-swap deadline" },
] as const;

const EMPTY_FORM: AcademicTermInput = {
  academicYear: "",
  season: "Winter",
  termStart: "",
  termEnd: "",
  teachingStart: "",
  teachingEnd: "",
  advisingDeadline: "",
  swapDeadline: "",
};

interface ApiResponse<T> {
  data?: T;
  error?: string;
  details?: {
    fieldErrors?: Record<string, string[] | undefined>;
  };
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
  const [form, setForm] = useState<AcademicTermInput>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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
            error instanceof Error ? error.message : "Unable to load academic terms"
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

  function updateDateField(
    field: (typeof DATE_FIELDS)[number]["key"],
    value: string
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
  }

  function startEditing(term: AcademicTerm) {
    setEditingTermId(term.id);
    setForm({ ...term });
    setFieldErrors({});
    setSubmitError("");
    setSuccessMessage("");
  }

  function cancelEditing() {
    setEditingTermId(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setSubmitError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setSuccessMessage("");

    const parsed = editingTermId
      ? updateTermDatesSchema.safeParse(form)
      : createTermSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError("Review the highlighted term details and try again.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const response = await fetch(
        editingTermId
          ? `/api/terms/${encodeURIComponent(editingTermId)}`
          : "/api/terms",
        {
          method: editingTermId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(parsed.data),
        }
      );
      const result: ApiResponse<AcademicTerm> | null = await response
        .json()
        .catch(() => null);
      if (redirectIfUnauthenticated(response.status)) return;
      if (!response.ok) {
        const serverFieldErrors = result?.details?.fieldErrors;
        if (serverFieldErrors) {
          const nextErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(serverFieldErrors)) {
            if (messages?.[0]) nextErrors[key] = messages[0];
          }
          setFieldErrors(nextErrors);
        }
        throw new Error(
          result?.error ??
            (editingTermId
              ? "Unable to update the academic term"
              : "Unable to create the academic term")
        );
      }
      if (!result?.data) {
        throw new Error("The server did not return the saved academic term");
      }

      const savedTerm = result.data;
      setTerms((current) =>
        editingTermId
          ? current.map((term) => (term.id === savedTerm.id ? savedTerm : term))
          : [savedTerm, ...current.filter((term) => term.id !== savedTerm.id)]
      );
      setEditingTermId(null);
      setForm(EMPTY_FORM);
      setSuccessMessage(`${savedTerm.season} ${savedTerm.academicYear} was ${editingTermId ? "updated" : "created"}.`);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to save the academic term"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Administrator"
          title="Academic terms"
          description="Create a term and set the term, teaching, advising, and whole-schedule-swap dates. Deadline dates remain open through the end of that day in Cairo."
        />

        <section aria-labelledby="create-term-heading" className="space-y-4">
          <SectionHeading
            id="create-term-heading"
            title={editingTermId ? "Update academic term dates" : "Create academic term"}
            description={
              editingTermId
                ? "Date changes take effect immediately, including changes to elapsed deadlines."
                : "A season can be created only once per academic year."
            }
          />
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-md border border-hairline bg-canvas p-6"
            noValidate
          >
            {submitError ? <Alert tone="error">{submitError}</Alert> : null}
            {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

            <div className="grid gap-4 md:grid-cols-2">
              {editingTermId ? (
                <div className="flex min-h-11 flex-col justify-center md:col-span-2">
                  <p className="text-caption text-muted">Term identity</p>
                  <p className="mt-1 text-sm font-medium text-ink">
                    {form.season} {form.academicYear}
                  </p>
                </div>
              ) : (
                <>
                  <TextField
                    label="Academic year"
                    name="academicYear"
                    placeholder="2026/2027"
                    value={form.academicYear}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        academicYear: event.target.value,
                      }))
                    }
                    error={fieldErrors.academicYear}
                    required
                    autoComplete="off"
                  />
                  <DropDown
                    label="Season"
                    value={form.season}
                    options={TERM_SEASONS.map((season) => ({
                      label: season,
                      value: season,
                    }))}
                    onChange={(event) => {
                      const season = TERM_SEASONS.find(
                        (candidate) => candidate === event.target.value
                      );
                      if (season) {
                        setForm((current) => ({
                          ...current,
                          season,
                        }));
                      }
                    }}
                  />
                </>
              )}
              {DATE_FIELDS.map(({ key, label }) => (
                <TextField
                  key={key}
                  type="date"
                  label={label}
                  name={key}
                  value={form[key]}
                  onChange={(event) => updateDateField(key, event.target.value)}
                  error={fieldErrors[key]}
                  required
                />
              ))}
            </div>

            <p className="text-sm text-muted">
              Teaching dates must fall within the term. Advising and swap
              deadlines are calendar dates in the Africa/Cairo time zone.
            </p>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <CreateSomethingButton
                type="submit"
                label={editingTermId ? "Save term dates" : "Create term"}
                isLoading={isSubmitting}
              />
              {editingTermId ? (
                <SecondaryButton
                  size="sm"
                  onClick={cancelEditing}
                  disabled={isSubmitting}
                >
                  Cancel
                </SecondaryButton>
              ) : null}
            </div>
          </form>
        </section>

        <section aria-labelledby="term-list-heading" className="space-y-4">
          <SectionHeading
            id="term-list-heading"
            title="Existing terms"
            count={terms.length}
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
            <div className="overflow-x-auto rounded-md border border-hairline">
              <table className="w-full min-w-[1120px] border-collapse text-left text-sm">
                <thead className="bg-surface-soft text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Academic year</th>
                    <th className="px-4 py-3 font-medium">Season</th>
                    {DATE_FIELDS.map(({ key, label }) => (
                      <th key={key} className="px-4 py-3 font-medium">
                        {label}
                      </th>
                    ))}
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {terms.map((term) => (
                    <tr key={term.id}>
                      <td className="px-4 py-3 font-medium text-ink">
                        {term.academicYear}
                      </td>
                      <td className="px-4 py-3 text-body">{term.season}</td>
                      {DATE_FIELDS.map(({ key }) => (
                        <td key={key} className="whitespace-nowrap px-4 py-3 text-body">
                          {displayDate(term[key])}
                        </td>
                      ))}
                      <td className="px-4 py-3">
                        <SecondaryButton
                          size="sm"
                          onClick={() => startEditing(term)}
                          disabled={isSubmitting}
                          aria-label={`Edit dates for ${term.season} ${term.academicYear}`}
                        >
                          Edit dates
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
    </PageShell>
  );
}
