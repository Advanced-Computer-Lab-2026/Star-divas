"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import { LOGIN_PATH } from "@/constants";
import type { ExtraHoursFinancialRecordPage } from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; key: string; page: ExtraHoursFinancialRecordPage }
  | { status: "error"; key: string; message: string; access: "signedOut" | "forbidden" | "retry" };

function statusTone(status: string): StatusBadgeTone {
  if (status === "paid") return "success";
  if (status === "failed" || status === "cancelled") return "error";
  if (status === "deferred") return "info";
  return "neutral";
}

export default function ExtraHoursFinancialRecordList() {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const params = new URLSearchParams({ limit: "20" });
  if (search) params.set("search", search);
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
        ? <EmptyState title={search
          ? "No matching financial records"
          : cursors.length === 1 ? "No extra-hours financial records yet" : "No more financial records"}>
          {search
            ? "Try another student ID, request ID or transaction reference."
            : "Extra-hours payments and deferred charges linked to a request will appear here."}
        </EmptyState>
        : <div className="overflow-x-auto rounded-md border border-hairline">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead className="bg-surface-soft text-caption text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Student</th>
                <th scope="col" className="px-4 py-3">Request</th>
                <th scope="col" className="px-4 py-3">Amount</th>
                <th scope="col" className="px-4 py-3">Settlement</th>
                <th scope="col" className="px-4 py-3">Reference</th>
                <th scope="col" className="px-4 py-3">Relevant date</th>
                <th scope="col" className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {page.items.map(record => <tr key={record.id} className="align-top">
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
              </tr>)}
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
  </section>;
}
