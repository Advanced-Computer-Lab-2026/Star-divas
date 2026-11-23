"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import SelectableTile from "@/components/ui/selectableTile";
import SecondaryButton from "@/components/ui/secondaryButton";
import { FINANCIAL_RATES } from "@/constants";
import type {
  AdvisingScheduleBuilderExtraCourse,
} from "@/types/advisingScheduleBuilder.types";
import type { ExtraHoursRequestListItem, ExtraHoursRequestListResponse } from "@/types/extraHours.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

interface ExtraHoursRequestsPanelProps {
  studentId: string;
  termId: string;
  courses: AdvisingScheduleBuilderExtraCourse[];
  probation: boolean;
  graduatingWithinOneYear: boolean;
  canRequest: boolean;
  isAdvisor: boolean;
}

async function fetchStudentRequests(studentId: string, termId: string): Promise<ExtraHoursRequestListResponse> {
  const params = new URLSearchParams({ studentId, termId, pageSize: "50" });
  const response = await fetch(`/api/extra-hours-requests?${params}`, {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 401) {
    window.location.replace("/api/auth/logout");
    throw new Error("Your session has expired.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !data.data) {
    throw new Error(data?.error ?? "Unable to load extra-hours requests.");
  }
  return data.data as ExtraHoursRequestListResponse;
}

export default function ExtraHoursRequestsPanel({
  studentId,
  termId,
  courses,
  probation,
  graduatingWithinOneYear,
  canRequest,
  isAdvisor,
}: ExtraHoursRequestsPanelProps) {
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [result, setResult] = useState<ExtraHoursRequestListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState("");
  const selectedCourses = useMemo(
    () => selectedCodes.flatMap((code) => {
      const course = courses.find((candidate) => candidate.code === code);
      return course ? [course] : [];
    }),
    [courses, selectedCodes],
  );
  const totalHours = selectedCourses.reduce((sum, course) => sum + course.creditHours, 0);
  const totalCost = selectedCourses.reduce(
    (sum, course) => sum + course.creditHours * (
      course.isRepeat
        ? FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR
        : FINANCIAL_RATES.NEW_COURSE_PER_HOUR
    ),
    0,
  );

  const loadRequests = useCallback(async () => {
    try {
      setError("");
      setResult(await fetchStudentRequests(studentId, termId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load extra-hours requests.");
    } finally {
      setLoading(false);
    }
  }, [studentId, termId]);

  useEffect(() => {
    let cancelled = false;
    fetchStudentRequests(studentId, termId)
      .then((data) => {
        if (cancelled) return;
        setError("");
        setResult(data);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load extra-hours requests.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [studentId, termId]);

  async function submitRequest() {
    setSubmitting(true);
    setActionError("");
    setSuccess("");
    try {
      const response = await fetch("/api/extra-hours-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ studentId, termId, courseCodes: selectedCodes }),
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.error ?? "Unable to submit the extra-hours request.");
      }
      setSelectedCodes([]);
      setSuccess(`Request submitted for ${data.data.requestedHours} hours. Itemized total: EGP ${data.data.totalCost}.`);
      await loadRequests();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to submit the extra-hours request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function withdraw(request: ExtraHoursRequestListItem) {
    setWithdrawingId(String(request._id));
    setActionError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/extra-hours-requests/${encodeURIComponent(String(request._id))}/withdraw`, {
        method: "POST",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.error ?? "Unable to withdraw the request.");
      }
      setSuccess("Extra-hours request withdrawn before Coordinator review.");
      await loadRequests();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to withdraw the request.");
    } finally {
      setWithdrawingId("");
    }
  }

  return (
    <section aria-labelledby="extra-hours-requests-heading" className="space-y-4 rounded-md border border-hairline bg-canvas p-6">
      <div className="space-y-1">
        <h3 id="extra-hours-requests-heading" className="text-title-md font-normal text-ink">Extra-hours requests</h3>
        <p className="text-sm text-muted">
          Requests are reviewed by a Coordinator; approval alone does not add courses to the usable schedule.
          One-year graduation eligibility currently uses semester 9 or 10 and should be reviewed.
        </p>
      </div>
      {isAdvisor ? <Link className="inline-flex min-h-11 items-center text-sm text-link active:text-link-active" href={`/advisor/financial-reversals?studentId=${encodeURIComponent(studentId)}`}>Request a refund or cancellation for this student</Link> : null}
      {!isAdvisor ? (
        <Alert tone="info">Only Advisors can submit extra-hours requests. Review requests from the Coordinator extra-hours page.</Alert>
      ) : !canRequest ? (
        <Alert tone="info">Submit extra-hours requests while the advising schedule is an editable draft.</Alert>
      ) : probation ? (
        <Alert tone="info">Probation students cannot request extra credit hours.</Alert>
      ) : courses.length > 0 ? (
        <div className="space-y-3">
          <fieldset disabled={submitting} className="space-y-2">
            <legend className="text-sm font-medium text-ink">Courses to include in the request</legend>
            {courses.map((course) => {
              const checked = selectedCodes.includes(course.code);
              return (
                <SelectableTile
                  key={course.code}
                  selected={checked}
                  disabled={submitting || (!checked && selectedCodes.length >= 20)}
                  onClick={() => setSelectedCodes((current) =>
                    checked ? current.filter((code) => code !== course.code) : [...current, course.code],
                  )}
                  className="flex-row items-center justify-between gap-3 rounded-sm py-2"
                >
                  <span className="min-w-0 flex-1">{course.code} · {course.title}</span>
                  <span className="whitespace-nowrap text-muted">
                    {course.creditHours} h · {course.isRepeat
                      ? `repeat · EGP ${FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR.toLocaleString("en-US")}/h`
                      : `new · EGP ${FINANCIAL_RATES.NEW_COURSE_PER_HOUR.toLocaleString("en-US")}/h`}
                  </span>
                </SelectableTile>
              );
            })}
          </fieldset>
          {selectedCodes.length >= 20 ? (
            <p className="text-sm text-muted">A request can include up to 20 courses.</p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {totalHours} requested hour{totalHours === 1 ? "" : "s"} · EGP {totalCost.toLocaleString("en-US")} estimated
              {graduatingWithinOneYear ? " · one-year graduation limit applies" : ""}
            </p>
            <SecondaryButton size="sm" onClick={submitRequest} disabled={submitting || selectedCodes.length === 0}>
              {submitting ? "Submitting…" : "Submit extra-hours request"}
            </SecondaryButton>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">No remaining or previously attempted courses are available to request.</p>
      )}
      {actionError ? <Alert tone="error">{actionError}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {loading ? <Alert>Loading extra-hours requests…</Alert> : null}
      {error ? (
        <Alert tone="error" title="Unable to load requests">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <SecondaryButton size="sm" onClick={() => { setLoading(true); void loadRequests(); }}>Retry</SecondaryButton>
          </div>
        </Alert>
      ) : null}
      {!loading && !error && result?.items.length === 0 ? (
        <p className="text-sm text-muted">No extra-hours requests for this student and term.</p>
      ) : null}
      {!loading && !error && result?.items.length ? (
        <ul className="divide-y divide-hairline">
          {result.items.map((request) => (
            <li key={String(request._id)} className="space-y-3 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">
                    {request.requestedHours} hours · EGP {request.totalCost.toLocaleString("en-US")}
                  </p>
                  <p className="text-sm text-muted">
                    {humanizeLabel(request.coordinatorDecision)} · {humanizeLabel(request.settlementStatus ?? "not selected")} · {formatCairoDateTime(request.submittedAt)}
                  </p>
                </div>
                {request.canWithdraw ? (
                  <SecondaryButton
                    size="sm"
                    tone="danger"
                    onClick={() => void withdraw(request)}
                    disabled={Boolean(withdrawingId)}
                  >
                    {withdrawingId === String(request._id) ? "Withdrawing…" : "Withdraw"}
                  </SecondaryButton>
                ) : null}
              </div>
              <ul className="space-y-1 text-sm text-body">
                {request.courses.map((course) => (
                  <li key={course.code}>
                    {course.code}: {course.creditHours} h × EGP {course.pricePerHour.toLocaleString("en-US")} = EGP {course.subtotal.toLocaleString("en-US")}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">
                Coordinator note: {request.coordinatorNote ?? "No decision yet"}.
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
