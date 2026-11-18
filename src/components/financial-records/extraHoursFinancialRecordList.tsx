"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import ExtraHoursFinancialRecordDetailsDialog from "@/components/financial-records/extraHoursFinancialRecordDetailsDialog";
import { FINANCIAL_RECORD_STATUSES, SETTLEMENT_OPTIONS, LOGIN_PATH } from "@/constants";
import type { ExtraHoursFinancialRecordFilters } from "@/types/extraHoursFinancialRecord.types";
import type {
  ExtraHoursFinancialRecord,
  ExtraHoursFinancialRecordPage,
} from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

function includes<const T extends readonly string[]>(values: T, value: string): value is T[number] {
  return values.some(candidate => candidate === value);
}

type LoadState =
  | { status: "loading" }
  | { status: "ready"; key: string; page: ExtraHoursFinancialRecordPage }
  | { status: "error"; key: string; message: string; access: "signedOut" | "forbidden" | "retry" };

type ExportFormat = "csv" | "pdf";

function statusTone(status: string): StatusBadgeTone {
  if (status === "paid") return "success";
  if (status === "failed" || status === "cancelled") return "error";
  if (status === "deferred") return "info";
  return "neutral";
}

export function ExtraHoursFinancialRecordRow({
  record,
  onSelect,
}: {
  record: ExtraHoursFinancialRecord;
  onSelect: () => void;
}) {
  return <tr className="align-top">
    <td className="px-4 py-4">
      <p className="font-medium text-ink">{record.student.fullName}</p>
      <p className="mt-1 text-muted">{record.student.studentId}</p>
    </td>
    <td className="px-4 py-4">
      <p className="break-all font-medium text-ink">{record.request.id}</p>
      <p className="mt-1 text-muted">{record.request.requestedHours} extra hours</p>
    </td>
    <td className="whitespace-nowrap px-4 py-4 font-medium text-ink">{formatWalletAmount(record.amount)}</td>
    <td className="px-4 py-4">{humanizeLabel(record.settlementOption)}</td>
    <td className="max-w-56 break-all px-4 py-4">
      <p className="font-medium text-ink">{record.referenceNumber}</p>
      {record.installmentPeriod && <p className="mt-1 text-muted">{record.installmentPeriod}</p>}
      <p className="mt-1 text-muted">{humanizeLabel(record.recordType)}</p>
    </td>
    <td className="whitespace-nowrap px-4 py-4 text-body">
      <time dateTime={record.createdAt}>{formatCairoDateTime(record.createdAt)}</time>
      <span className="mt-1 block text-muted">Cairo time</span>
    </td>
    <td className="px-4 py-4">
      <StatusBadge tone={statusTone(record.status)} dot>{humanizeLabel(record.status)}</StatusBadge>
    </td>
    <td className="px-4 py-4">
      <SecondaryButton
        type="button"
        size="sm"
        aria-label={`View details for financial record ${record.id}`}
        onClick={onSelect}
      >
        View details
      </SecondaryButton>
    </td>
  </tr>;
}

export default function ExtraHoursFinancialRecordList({ canReverseDirectly = false }: { canReverseDirectly?: boolean }) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filterInputs, setFilterInputs] = useState<ExtraHoursFinancialRecordFilters>({});
  const [filters, setFilters] = useState<ExtraHoursFinancialRecordFilters>({});
  const [selectedRecord, setSelectedRecord] = useState<ExtraHoursFinancialRecord | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const params = new URLSearchParams({ limit: "20" });
  if (search) params.set("search", search);
  if (filters.fromDate) params.set("fromDate", filters.fromDate);
  if (filters.toDate) params.set("toDate", filters.toDate);
  if (filters.settlementOption) params.set("settlementOption", filters.settlementOption);
  if (filters.status) params.set("status", filters.status);
  const cursor = cursors.at(-1);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  const key = query + ":" + revision;
  const current = state.status !== "loading" && state.key === key ? state : null;
  const page = current?.status === "ready" ? current.page : null;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/financial-records/extra-hours?" + query, {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
        });
        const result = await response.json() as { data?: ExtraHoursFinancialRecordPage; error?: string };
        if (controller.signal.aborted) return;
        if (response.ok && result.data) {
          setState({ status: "ready", key, page: result.data });
        } else {
          setState({
            status: "error",
            key,
            access: response.status === 401 ? "signedOut" : response.status === 403 ? "forbidden" : "retry",
            message: result.error ?? "Unable to load extra-hours financial records. Please try again.",
          });
        }
      } catch {
        if (!controller.signal.aborted) setState({
          status: "error",
          key,
          access: "retry",
          message: "Unable to load extra-hours financial records. Check your connection and try again.",
        });
      }
    }
    void load();
    return () => controller.abort();
  }, [query, key]);

  function refresh() {
    setCursors([null]);
    setRevision(value => value + 1);
  }

  function handleReversed(action: "refund" | "cancel") {
    setSelectedRecord(null);
    setSuccessMessage(action === "refund"
      ? "The payment was refunded to the student's wallet."
      : "The deferred charge was cancelled without a wallet credit.");
    setRevision(value => value + 1);
  }

  async function exportRecords(format: ExportFormat) {
    setExportingFormat(format);
    setExportError(null);
    try {
      const exportParams = new URLSearchParams({ format });
      if (search) exportParams.set("search", search);
      if (filters.fromDate) exportParams.set("fromDate", filters.fromDate);
      if (filters.toDate) exportParams.set("toDate", filters.toDate);
      if (filters.settlementOption) exportParams.set("settlementOption", filters.settlementOption);
      if (filters.status) exportParams.set("status", filters.status);
      const response = await fetch("/api/financial-records/extra-hours/export?" + exportParams.toString(), {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error ?? `Unable to export financial records (${response.status}).`);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `extra-hours-financial-records.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setSuccessMessage(`Filtered financial records exported as ${format.toUpperCase()}.`);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Unable to export financial records. Please try again.");
    } finally {
      setExportingFormat(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setCursors([null]);
    setRevision(value => value + 1);
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
    setCursors([null]);
    setRevision(value => value + 1);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters({ ...filterInputs });
    setCursors([null]);
    setRevision(value => value + 1);
  }

  function clearFilters() {
    setFilterInputs({});
    setFilters({});
    setCursors([null]);
    setRevision(value => value + 1);
  }

  const hasFilters = Boolean(filters.fromDate || filters.toDate || filters.settlementOption || filters.status);
  const hasFilterInputs = Boolean(filterInputs.fromDate || filterInputs.toDate || filterInputs.settlementOption || filterInputs.status);

  return <section aria-busy={!current} className="space-y-4 py-section">
    <form onSubmit={submitSearch} className="flex flex-col items-end gap-3 sm:flex-row">
      <TextField
        label="Search financial records"
        value={searchInput}
        onChange={event => setSearchInput(event.target.value)}
        placeholder="Student ID, request ID or reference"
        helperText="Student IDs match exactly; request IDs match exactly; references match any part, ignoring case."
        maxLength={100}
        className="w-full"
      />
      <div className="flex w-full shrink-0 gap-2 sm:w-auto">
        <SecondaryButton type="submit" size="sm" disabled={!current}>Search</SecondaryButton>
        {search && <SecondaryButton type="button" size="sm" onClick={clearSearch}>Clear</SecondaryButton>}
      </div>
    </form>
    {successMessage && <Alert tone="success">{successMessage}</Alert>}
    {exportError && <Alert tone="error">{exportError}</Alert>}
    <form onSubmit={applyFilters} className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4">
      <h2 className="text-title-md font-normal text-ink">Filter financial records</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <TextField
          type="date"
          label="From date"
          value={filterInputs.fromDate ?? ""}
          onChange={event => setFilterInputs(value => ({
            ...value,
            fromDate: event.target.value || undefined,
          }))}
          max={filterInputs.toDate}
        />
        <TextField
          type="date"
          label="To date"
          value={filterInputs.toDate ?? ""}
          onChange={event => setFilterInputs(value => ({
            ...value,
            toDate: event.target.value || undefined,
          }))}
          min={filterInputs.fromDate}
        />
        <DropDown
          label="Settlement option"
          value={filterInputs.settlementOption ?? ""}
          onChange={event => {
            const option = event.target.value;
            setFilterInputs(value => ({
              ...value,
              settlementOption: includes(SETTLEMENT_OPTIONS, option) ? option : undefined,
            }));
          }}
        >
          <option value="">All settlement options</option>
          {SETTLEMENT_OPTIONS.map(option => <option key={option} value={option}>{humanizeLabel(option)}</option>)}
        </DropDown>
        <DropDown
          label="Status"
          value={filterInputs.status ?? ""}
          onChange={event => {
            const status = event.target.value;
            setFilterInputs(value => ({
              ...value,
              status: includes(FINANCIAL_RECORD_STATUSES, status) ? status : undefined,
            }));
          }}
        >
          <option value="">All statuses</option>
          {FINANCIAL_RECORD_STATUSES.map(status => <option key={status} value={status}>{humanizeLabel(status)}</option>)}
        </DropDown>
      </div>
      <div className="flex flex-wrap gap-2">
        <SecondaryButton type="submit" size="sm" disabled={!current}>Apply filters</SecondaryButton>
        {(hasFilters || hasFilterInputs) && <SecondaryButton type="button" size="sm" onClick={clearFilters}>Clear filters</SecondaryButton>}
      </div>
    </form>
    <div role="group" aria-label="Export filtered financial records" className="flex flex-wrap gap-2">
        <SecondaryButton type="button" size="sm" disabled={!current || exportingFormat !== null}
          onClick={() => void exportRecords("csv")}>
          {exportingFormat === "csv" ? "Preparing CSV…" : "Export CSV"}
        </SecondaryButton>
        <SecondaryButton type="button" size="sm" disabled={!current || exportingFormat !== null}
          onClick={() => void exportRecords("pdf")}>
          {exportingFormat === "pdf" ? "Preparing PDF…" : "Export PDF"}
        </SecondaryButton>
    </div>
    {!current && <Alert>Loading extra-hours financial records…</Alert>}
    {current?.status === "error" && <div className="space-y-4">
      <Alert tone="error">{current.message}</Alert>
      {current.access === "signedOut"
        ? <Link href={LOGIN_PATH} className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>
        : current.access === "forbidden"
          ? <Link href="/" className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link>
          : <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}
    </div>}
    {page && <>
      {page.items.length === 0
        ? <EmptyState title={search || hasFilters
          ? "No matching financial records"
          : cursors.length === 1 ? "No extra-hours financial records yet" : "No more financial records"}>
          {search || hasFilters
            ? "Try changing the search or clearing one or more filters."
            : "Extra-hours payments and deferred charges linked to a request will appear here."}
        </EmptyState>
        : <div className="overflow-x-auto rounded-md border border-hairline">
          <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
            <thead className="bg-surface-soft text-caption text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Student</th>
                <th scope="col" className="px-4 py-3">Request</th>
                <th scope="col" className="px-4 py-3">Amount</th>
                <th scope="col" className="px-4 py-3">Settlement</th>
                <th scope="col" className="px-4 py-3">Reference</th>
                <th scope="col" className="px-4 py-3">Relevant date</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {page.items.map(record => <ExtraHoursFinancialRecordRow
                key={record.id}
                record={record}
                onSelect={() => setSelectedRecord(record)}
              />)}
            </tbody>
          </table>
        </div>}
      {(cursors.length > 1 || page.nextCursor) && <nav aria-label="Financial-record pages"
        className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
        <SecondaryButton size="sm" disabled={cursors.length === 1}
          onClick={() => setCursors(value => value.slice(0, -1))}>Previous</SecondaryButton>
        <span className="text-sm text-muted">Page {cursors.length}</span>
        <SecondaryButton size="sm" disabled={!page.nextCursor}
          onClick={() => setCursors(value => [...value, page.nextCursor])}>Next</SecondaryButton>
      </nav>}
    </>}
    {selectedRecord && <ExtraHoursFinancialRecordDetailsDialog
      record={selectedRecord}
      canReverseDirectly={canReverseDirectly}
      onClose={() => setSelectedRecord(null)}
      onReversed={handleReversed}
    />}
  </section>;
}
