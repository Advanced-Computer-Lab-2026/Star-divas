"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import { TERM_SEASONS } from "@/constants";
import {
  TERM_DATE_ERROR,
  TERM_DATE_FIELDS,
  TERM_DATE_PLACEHOLDER,
  formatTermDateInput,
  isoToTermDate,
  termDateToIso,
  type TermDateKey,
} from "@/components/admin/termDateFields";
import type { AcademicTerm, AcademicTermInput } from "@/types/term.types";
import {
  createTermSchema,
  updateTermDatesSchema,
} from "@/validators/term.validator";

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

interface AcademicTermDialogProps {
  term: AcademicTerm | null;
  onClose: () => void;
  onSaved: (term: AcademicTerm, mode: "create" | "edit") => void;
}

function initialForm(term: AcademicTerm | null): AcademicTermInput {
  if (!term) return EMPTY_FORM;
  return {
    academicYear: term.academicYear,
    season: term.season,
    termStart: term.termStart,
    termEnd: term.termEnd,
    teachingStart: term.teachingStart,
    teachingEnd: term.teachingEnd,
    advisingDeadline: term.advisingDeadline,
    swapDeadline: term.swapDeadline,
  };
}

function initialDateText(term: AcademicTerm | null): Record<TermDateKey, string> {
  return Object.fromEntries(
    TERM_DATE_FIELDS.map(({ key }) => [key, term ? isoToTermDate(term[key]) : ""])
  ) as Record<TermDateKey, string>;
}

export default function AcademicTermDialog({
  term,
  onClose,
  onSaved,
}: AcademicTermDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<AcademicTermInput>(() => initialForm(term));
  const [dateText, setDateText] = useState(() => initialDateText(term));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mode = term ? "edit" : "create";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function closeDialog() {
    if (isSubmitting) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeDialog();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    const invalidDates: Record<string, string> = {};
    for (const { key } of TERM_DATE_FIELDS) {
      if (dateText[key] && !termDateToIso(dateText[key])) {
        invalidDates[key] = TERM_DATE_ERROR;
      }
    }

    const parsed =
      mode === "edit"
        ? updateTermDatesSchema.safeParse(form)
        : createTermSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = { ...invalidDates };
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
    if (Object.keys(invalidDates).length > 0) {
      setFieldErrors(invalidDates);
      setSubmitError("Review the highlighted term details and try again.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const response = await fetch(
        mode === "edit" && term
          ? `/api/terms/${encodeURIComponent(term.id)}`
          : "/api/terms",
        {
          method: mode === "edit" ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(parsed.data),
        }
      );
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }

      const result: ApiResponse<AcademicTerm> | null = await response
        .json()
        .catch(() => null);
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
            (mode === "edit"
              ? "Unable to update the academic term"
              : "Unable to create the academic term")
        );
      }
      if (!result?.data) {
        throw new Error("The server did not return the saved academic term");
      }

      onSaved(result.data, mode);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to save the academic term"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'))
          .filter(element => element.getClientRects().length > 0 && !element.closest('[inert]'));
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-3xl overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="term-dialog-title"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6 p-6">
        <header className="space-y-2 border-b border-hairline pb-4">
          <p className="text-caption text-muted">Academic terms</p>
          <h2 id="term-dialog-title" className="text-title-lg font-normal text-ink">
            {mode === "edit" ? "Edit academic term dates" : "Create academic term"}
          </h2>
          <p className="text-sm text-body">
            {mode === "edit"
              ? "Changes take effect immediately, including changes to elapsed deadlines."
              : "Set the academic year, season, and all term dates."}
          </p>
        </header>

        {submitError ? <Alert tone="error">{submitError}</Alert> : null}

        <div className="grid gap-4 md:grid-cols-2">
          {mode === "edit" && term ? (
            <div className="flex min-h-11 flex-col justify-center md:col-span-2">
              <p className="text-caption text-muted">Term identity</p>
              <p className="mt-1 text-sm font-medium text-ink">
                {term.season} {term.academicYear}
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
                autoFocus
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
                    setForm((current) => ({ ...current, season }));
                  }
                }}
              />
            </>
          )}
          {TERM_DATE_FIELDS.map(({ key, label }, index) => (
            <TextField
              key={key}
              type="text"
              inputMode="numeric"
              placeholder={TERM_DATE_PLACEHOLDER}
              maxLength={10}
              autoComplete="off"
              label={label}
              name={key}
              value={dateText[key]}
              onChange={(event) => {
                const text = formatTermDateInput(event.target.value);
                setDateText((current) => ({ ...current, [key]: text }));
                setForm((current) => ({ ...current, [key]: termDateToIso(text) ?? "" }));
                setFieldErrors((current) => ({ ...current, [key]: "" }));
              }}
              onBlur={() => {
                if (dateText[key] && !termDateToIso(dateText[key])) {
                  setFieldErrors((current) => ({ ...current, [key]: TERM_DATE_ERROR }));
                }
              }}
              error={fieldErrors[key]}
              required
              autoFocus={mode === "edit" && index === 0}
            />
          ))}
        </div>

        <p className="text-sm text-muted">
          Teaching dates must fall within the term. Advising and swap deadlines
          remain valid through the selected date in the Africa/Cairo time zone.
        </p>

        <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
          <SecondaryButton
            size="sm"
            onClick={closeDialog}
            disabled={isSubmitting}
          >
            Cancel
          </SecondaryButton>
          <CreateSomethingButton
            type="submit"
            label={mode === "edit" ? "Save changes" : "Create term"}
            isLoading={isSubmitting}
          />
        </footer>
      </form>
    </dialog>
  );
}
