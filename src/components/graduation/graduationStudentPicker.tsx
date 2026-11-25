"use client";

import Link from "next/link";
import SearchField from "@/components/ui/searchField";
import { useEffect, useState } from "react";
import { advisorRequest } from "@/components/advisors/advisorUi";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SectionHeading from "@/components/shared/sectionHeading";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { AdvisingStudentPage } from "@/types/advisor.types";

export default function GraduationStudentPicker({ initialSearch = "" }: { initialSearch?: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdvisingStudentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      advisorRequest<AdvisingStudentPage>(`/api/advising-students?${new URLSearchParams({ search: search.trim(), page: String(page) })}`, { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) { setData(result); setError(""); setLoading(false); } })
        .catch(reason => { if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : "Unable to load students."); setLoading(false); } });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, page, retry]);
  function changePage(next: number) { setPage(next); setLoading(true); setError(""); }
  return <section id="choose-student" className="space-y-4" aria-labelledby="graduation-students-heading" aria-busy={loading}>
    <SectionHeading id="graduation-students-heading" title="Choose a student" description="Select an advising student to open their plan or start a new one." />
    <SearchField label="Search students" placeholder="Student ID, name or GUC email" value={search} maxLength={100} onChange={event => { setSearch(event.target.value); setPage(1); setLoading(true); setError(""); }} />
    {error && <Alert tone="error"><p>{error}</p><SecondaryButton size="sm" className="mt-3" onClick={() => { setLoading(true); setError(""); setRetry(value => value + 1); }}>Retry student search</SecondaryButton></Alert>}
    {loading && <p className="text-sm text-muted" role="status">Loading students…</p>}
    {!loading && !error && data && <>
      <p className="text-sm text-muted" role="status">{data.total} {data.total === 1 ? "student" : "students"}</p>
      {!data.students.length ? <EmptyState>No advising students match your search.</EmptyState> : <ul className="space-y-3">{data.students.map(student => <li key={student._id}>
        <Link href={`/advisor/graduation-plans/new?studentId=${encodeURIComponent(student.studentId)}`} className="block space-y-1 rounded-md border border-hairline bg-canvas p-4 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info-border">
          <span className="block text-title-md">{student.fullName} · {student.studentId}</span>
          <span className="block break-words text-sm text-muted">{student.email}{student.major ? ` · ${student.major}` : ""}</span>
          <span className="block text-sm">Open graduation plan<span className="sr-only"> for {student.fullName}</span></span>
        </Link>
      </li>)}</ul>}
      {data.total > data.pageSize && <nav className="flex flex-wrap items-center justify-between gap-4" aria-label="Student search pages">
        <SecondaryButton size="sm" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous students</SecondaryButton>
        <span className="text-sm text-muted">Page {page} of {Math.ceil(data.total / data.pageSize)}</span>
        <SecondaryButton size="sm" disabled={page * data.pageSize >= data.total} onClick={() => changePage(page + 1)}>Next students</SecondaryButton>
      </nav>}
    </>}
  </section>;
}
