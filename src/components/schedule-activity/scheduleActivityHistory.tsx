"use client";

/**
 * File overview: Requirements 123–126 schedule activity history for
 * Coordinators and Administrators: list, filter, search and export. Used on the
 * global history pages and, with `studentId`, on a student's advising details.
 */
import { useEffect, useState, type FormEvent } from "react";
import { SCHEDULE_HISTORY_ACTIONS, SCHEDULE_HISTORY_ACTION_LABELS, type ScheduleHistoryAction } from "@/constants";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import type { ScheduleActivityEntryDTO, ScheduleActivityPage } from "@/types/scheduleActivity.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

interface Filters {
  action?: ScheduleHistoryAction;
  fromDate?: string;
  toDate?: string;
}

type ExportFormat = "csv" | "pdf";

type Result =
  | { key: string; status: "ready"; page: ScheduleActivityPage }
  | { key: string; status: "error"; message: string };

interface ScheduleActivityHistoryProps {
  /** Limits the history to one advising student (requirement 123, student details). */
  studentId?: string;
}

function isHistoryAction(value: string): value is ScheduleHistoryAction {
  return (SCHEDULE_HISTORY_ACTIONS as readonly string[]).includes(value);
}

function queryString(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null) as { error?: string; details?: { fieldErrors?: Record<string, string[]> } } | null;
  const fieldError = body?.details?.fieldErrors ? Object.values(body.details.fieldErrors).flat()[0] : undefined;
  return fieldError || body?.error || fallback;
}

function ActivityRow({ entry }: { entry: ScheduleActivityEntryDTO }) {
  return <tr className="align-top">
    <td className="whitespace-nowrap px-4 py-3 text-ink">{formatCairoDateTime(entry.occurredAt)}</td>
    <td className="whitespace-nowrap px-4 py-3 text-ink">{entry.studentId}</td>
    <td className="px-4 py-3">
      <StatusBadge tone={entry.action === "processSchedule" ? "success" : "info"}>
        {SCHEDULE_HISTORY_ACTION_LABELS[entry.action]}
      </StatusBadge>
    </td>
    <td className="px-4 py-3 text-ink">{entry.scheduleVersion ?? <span className="text-muted">Not recorded</span>}</td>
    <td className="px-4 py-3">
      {entry.staff ? <>
        <p className="text-ink">{entry.staff.fullName}</p>
        {entry.staff.email && <p className="break-all text-muted">{entry.staff.email}</p>}
        {entry.staff.role && <p className="text-muted">{humanizeLabel(entry.staff.role)}</p>}
      </> : <span className="text-muted">Not recorded</span>}
    </td>
    <td className="px-4 py-3 text-body">
      {entry.action === "reopenSchedule"
        ? entry.reopeningReason ?? <span className="text-muted">Not recorded</span>
        : <span className="text-muted">—</span>}
    </td>
  </tr>;
}

export default function ScheduleActivityHistory({ studentId }: ScheduleActivityHistoryProps) {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filterInputs, setFilterInputs] = useState<Filters>({});
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const filterQuery = { studentId, search: search || undefined, ...filters };
  const listQuery = queryString({ ...filterQuery, page });
  const requestKey = `${listQuery}#${revision}`;
  const current = result?.key === requestKey ? result : null;
  const shown = current ?? result;

  useEffect(() => {
    let active = true;
    fetch(`/api/schedule-activity?${listQuery}`, { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await errorMessage(response, "We couldn't load the schedule activity history."));
        const body = await response.json() as { data: ScheduleActivityPage };
        if (active) setResult({ key: requestKey, status: "ready", page: body.data });
      })
      .catch((error: unknown) => {
        if (active) setResult({
          key: requestKey,
          status: "error",
          message: error instanceof Error ? error.message : "We couldn't load the schedule activity history.",
        });
      });
    return () => { active = false; };
  }, [listQuery, requestKey]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
    setPage(1);
  }

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setFilters(filterInputs);
    setPage(1);
  }

  function clearFilters() {
    setFilterInputs({});
    setFilters({});
    setPage(1);
  }

  async function exportHistory(format: ExportFormat) {
    setExportingFormat(format);
    setExportError(null);
    try {
      const response = await fetch(`/api/schedule-activity/export?${queryString({ ...filterQuery, format })}`, {
        cache: "no-store", credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await errorMessage(response, "We couldn't export the schedule activity history."));
      const filename = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1]
        ?? `schedule-activity-history.${format}`;
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "We couldn't export the schedule activity history.");
    } finally {
      setExportingFormat(null);
    }
  }

  const hasFilters = Boolean(filters.action || filters.fromDate || filters.toDate);
  const hasFilterInputs = Boolean(filterInputs.action || filterInputs.fromDate || filterInputs.toDate);
  const data = shown?.status === "ready" ? shown.page : null;
  const idPrefix = studentId ? `student-activity-${studentId}` : "schedule-activity";

  return <section aria-labelledby={studentId ? `${idPrefix}-heading` : undefined} aria-busy={!current} className="space-y-4">
    {studentId && <SectionHeading
      id={`${idPrefix}-heading`}
      title="Schedule activity history"
      count={data?.total}
      description="Processing and reopening actions on this student's advising schedule, recorded automatically, newest first."
    />}
    <form onSubmit={submitSearch} className="flex flex-col items-end gap-3 sm:flex-row">
      <TextField
        label="Search schedule activity"
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        placeholder={studentId ? "Staff name or GUC email" : "Student ID, staff name or GUC email"}
        helperText={studentId
          ? "Matches any part of the staff member's name or email, ignoring case."
          : "Student IDs match from the start; staff names and emails match any part, ignoring case."}
        maxLength={100}
        className="w-full"
      />
      <div className="flex w-full shrink-0 gap-2 sm:w-auto">
        <SecondaryButton type="submit" size="sm">Search</SecondaryButton>
        {search && <SecondaryButton type="button" size="sm" onClick={clearSearch}>Clear</SecondaryButton>}
      </div>
    </form>

    <form onSubmit={applyFilters} className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4">
      <h3 className="text-title-md font-normal text-ink">Filter schedule activity</h3>
      <div className="grid gap-4 md:grid-cols-3">
        <DropDown
          label="Action type"
          value={filterInputs.action ?? ""}
          onChange={(event) => {
            const action = event.target.value;
            setFilterInputs((value) => ({ ...value, action: isHistoryAction(action) ? action : undefined }));
          }}
        >
          <option value="">All actions</option>
          {SCHEDULE_HISTORY_ACTIONS.map((action) => <option key={action} value={action}>{SCHEDULE_HISTORY_ACTION_LABELS[action]}</option>)}
        </DropDown>
        <TextField
          type="date"
          label="From date"
          value={filterInputs.fromDate ?? ""}
          onChange={(event) => setFilterInputs((value) => ({ ...value, fromDate: event.target.value || undefined }))}
          max={filterInputs.toDate}
        />
        <TextField
          type="date"
          label="To date"
          value={filterInputs.toDate ?? ""}
          onChange={(event) => setFilterInputs((value) => ({ ...value, toDate: event.target.value || undefined }))}
          min={filterInputs.fromDate}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <SecondaryButton type="submit" size="sm">Apply filters</SecondaryButton>
        {(hasFilters || hasFilterInputs) && <SecondaryButton type="button" size="sm" onClick={clearFilters}>Clear filters</SecondaryButton>}
      </div>
    </form>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted" aria-live="polite">
        {data ? `${data.total} ${data.total === 1 ? "entry" : "entries"}${search || hasFilters ? " match" : ""}` : " "}
      </p>
      <div role="group" aria-label="Export the displayed schedule activity" className="flex flex-wrap gap-2">
        <SecondaryButton type="button" size="sm" disabled={!data || data.total === 0 || exportingFormat !== null}
          onClick={() => void exportHistory("csv")}>
          {exportingFormat === "csv" ? "Preparing CSV…" : "Export CSV"}
        </SecondaryButton>
        <SecondaryButton type="button" size="sm" disabled={!data || data.total === 0 || exportingFormat !== null}
          onClick={() => void exportHistory("pdf")}>
          {exportingFormat === "pdf" ? "Preparing PDF…" : "Export PDF"}
        </SecondaryButton>
      </div>
    </div>
    {exportError && <Alert tone="error">{exportError}</Alert>}

    {!shown && <Alert>Loading schedule activity…</Alert>}
    {shown?.status === "error" && <Alert tone="error">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p>{shown.message}</p>
        <SecondaryButton size="sm" onClick={() => setRevision((value) => value + 1)}>Retry</SecondaryButton>
      </div>
    </Alert>}
    {data && (data.entries.length === 0
      ? <EmptyState title={search || hasFilters ? "No matching schedule activity" : "No schedule activity yet"}>
        {search || hasFilters
          ? "Try a different search or clear one or more filters."
          : studentId
            ? "Processing and reopening this student's schedule will be recorded here automatically."
            : "Processing and reopening advising schedules will be recorded here automatically."}
      </EmptyState>
      : <div role="region" aria-label="Schedule activity entries" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="bg-surface-soft text-caption text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Date and time</th>
              <th scope="col" className="px-4 py-3">Student ID</th>
              <th scope="col" className="px-4 py-3">Action</th>
              <th scope="col" className="px-4 py-3">Schedule version</th>
              <th scope="col" className="px-4 py-3">Staff member</th>
              <th scope="col" className="px-4 py-3">Reopening reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {data.entries.map((entry) => <ActivityRow key={entry.id} entry={entry} />)}
          </tbody>
        </table>
      </div>)}

    {data && data.totalPages > 1 && <nav aria-label="Schedule activity pages" className="flex flex-wrap items-center justify-between gap-3">
      <SecondaryButton size="sm" disabled={page <= 1 || !current} onClick={() => setPage((value) => Math.max(1, value - 1))}>
        Previous page
      </SecondaryButton>
      <p className="text-sm text-muted">Page {data.page} of {data.totalPages}</p>
      <SecondaryButton size="sm" disabled={page >= data.totalPages || !current} onClick={() => setPage((value) => value + 1)}>
        Next page
      </SecondaryButton>
    </nav>}
  </section>;
}
