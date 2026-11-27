"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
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
  const shortId = (id: string) => (id.length > 10 ? `…${id.slice(-8)}` : id);
  const [date, time] = formatCairoDateTime(record.createdAt).split(", ");
  return <tr className="align-top transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover">
    <td className="px-3 py-3.5">
      <p className="whitespace-nowrap font-semibold text-ink">{record.student.fullName}</p>
      <p className="mt-0.5 text-caption text-muted">{record.student.studentId}</p>
      <div className="mt-2 flex items-center gap-2 whitespace-nowrap text-caption text-muted">
        <StatusBadge tone={statusTone(record.status)} dot>{humanizeLabel(record.status)}</StatusBadge>
        <span>{humanizeLabel(record.settlementOption)}</span>
      </div>
    </td>
    <td className="px-3 py-3.5">
      <p className="whitespace-nowrap font-medium text-ink tabular-nums" title={record.request.id}>{shortId(record.request.id)}</p>
      <p className="mt-0.5 whitespace-nowrap text-caption text-muted">{record.request.requestedHours} extra hours</p>
    </td>
    <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-ink tabular-nums">{formatWalletAmount(record.amount)}</td>
    <td className="px-3 py-3.5">
      <p className="max-w-48 truncate font-medium text-ink" title={record.referenceNumber}>{record.referenceNumber}</p>
      <p className="mt-0.5 max-w-48 text-caption text-muted">{humanizeLabel(record.recordType)}{record.installmentPeriod ? ` · ${record.installmentPeriod}` : ""}</p>
    </td>
    <td className="whitespace-nowrap px-3 py-3.5 text-body tabular-nums">
      <time dateTime={record.createdAt} title={`${formatCairoDateTime(record.createdAt)} (Cairo time)`}>
        <span className="block">{date}</span>
        {time ? <span className="mt-0.5 block text-caption text-muted">{time}</span> : null}
      </time>
    </td>
    <td className="px-3 py-3.5 text-right">
      <SecondaryButton
        type="button"
        size="sm"
        className="whitespace-nowrap"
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

  function applyFilters(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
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

  return <section aria-busy={!current} className="space-y-4 pb-section pt-6">
    <form onSubmit={submitSearch}>
      <SearchField
        label="Search financial records"
        value={searchInput}
        onChange={event => setSearchInput(event.target.value)}
        placeholder="Student ID, request ID or reference"
        maxLength={100}
        action={<>
          <FilterMenu columns={2} activeCount={Object.values(filters).filter(Boolean).length} onClear={clearFilters} onApply={() => applyFilters()}>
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
          </FilterMenu>
          <SecondaryButton type="submit" size="sm" disabled={!current}>Search</SecondaryButton>
          {search && <SecondaryButton type="button" size="sm" onClick={clearSearch}>Clear</SecondaryButton>}
        </>}
      />
    </form>
    {successMessage && <Alert tone="success">{successMessage}</Alert>}
    {exportError && <Alert tone="error">{exportError}</Alert>}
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
        : <div role="region" aria-label="Extra-hours financial records" tabIndex={0} className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <caption className="sr-only">Extra-hours financial records. Each student row shows its status and settlement option; dates are Cairo time.</caption>
            <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
              <tr>
                <th scope="col" className="px-3 py-3">Student</th>
                <th scope="col" className="px-3 py-3">Request</th>
                <th scope="col" className="px-3 py-3">Amount</th>
                <th scope="col" className="px-3 py-3">Reference</th>
                <th scope="col" className="px-3 py-3">Date</th>
                <th scope="col" className="px-3 py-3"><span className="sr-only">Details</span></th>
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
