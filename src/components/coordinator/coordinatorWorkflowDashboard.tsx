"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import { STUDENT_TYPE_LABELS } from "@/components/students/studentTypeLabels";
import type {
  CoordinatorWorkflowDashboard as CoordinatorWorkflowDashboardData,
  CoordinatorWorkflowDashboardGroup,
} from "@/types/coordinatorWorkflowDashboard.types";
import { formatCairoDateTime, formatSeason, humanizeLabel } from "@/utils/format.utils";

type StudentTypeFilter = "all" | "advisingStudent" | "normalStudent";

function advisorLabel(group: CoordinatorWorkflowDashboardGroup) {
  return group.advisorName ?? (
    group.studentType === "normalStudent" ? "No assigned Advisor" : "Unassigned"
  );
}

export default function CoordinatorWorkflowDashboard() {
  const [dashboard, setDashboard] = useState<CoordinatorWorkflowDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [studentTypeFilter, setStudentTypeFilter] = useState<StudentTypeFilter>("all");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/coordinator/workflow", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Sign in to view the Coordinator workflow dashboard."
              : response.status === 403
                ? "This dashboard is available to Coordinators."
                : result?.error ?? "The workflow dashboard could not be loaded.",
          );
        }
        if (!result?.success || !Array.isArray(result?.data?.groups)) {
          throw new Error("The workflow dashboard returned an invalid response.");
        }
        if (active) setDashboard(result.data as CoordinatorWorkflowDashboardData);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Unable to load workflow activity.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const groupsByStudentType = (dashboard?.groups ?? []).reduce<
    Map<CoordinatorWorkflowDashboardGroup["studentType"], CoordinatorWorkflowDashboardGroup[]>
  >((groups, group) => {
    groups.set(group.studentType, [...(groups.get(group.studentType) ?? []), group]);
    return groups;
  }, new Map());

  const advisingGroups = groupsByStudentType.get("advisingStudent") ?? [];
  const normalGroups = groupsByStudentType.get("normalStudent") ?? [];

  const termLabel = dashboard
    ? dashboard.academicTerm
      ? `${formatSeason(dashboard.academicTerm.season)} ${dashboard.academicTerm.academicYear}`
      : "No current term"
    : "—";

  const ready = !loading && !error && dashboard !== null;
  const triageMetrics = [
    {
      label: "Academic term",
      value: termLabel,
      dotColor: "bg-[#007AFF]",
      compact: true,
    },
    {
      label: "Students in scope",
      value: ready ? String(dashboard.studentCount) : "—",
      dotColor: "bg-[#5856D6]",
      compact: false,
    },
    {
      label: "Pending items",
      value: ready ? String(dashboard.itemCount) : "—",
      dotColor: "bg-[#FF9500]",
      compact: false,
    },
    {
      label: "Triage groups",
      value: ready ? String(dashboard.groups.length) : "—",
      dotColor: "bg-[#34C759]",
      compact: false,
    },
  ];

  const visibleTypes: ReadonlyArray<CoordinatorWorkflowDashboardGroup["studentType"]> =
    studentTypeFilter === "all"
      ? ["normalStudent", "advisingStudent"]
      : [studentTypeFilter];

  const hasVisibleGroups = visibleTypes.some(
    (type) => (groupsByStudentType.get(type)?.length ?? 0) > 0
  );

  return (
    <PageShell>
      <PageHeader
        kicker="Coordinator workspace"
        title="Pending work"
        description="System-derived workflow status, blocking steps, and requests awaiting action for every student in the current academic term."
        meta={dashboard
          ? dashboard.academicTerm
            ? `${formatSeason(dashboard.academicTerm.season)} ${dashboard.academicTerm.academicYear}`
            : "No current academic term"
          : undefined}
      />

      <div className="space-y-section py-section">
        <section aria-label="Triage summary">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {triageMetrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg border border-hairline bg-canvas p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${metric.dotColor}`}
                    aria-hidden="true"
                  />
                  <p className="text-caption font-medium text-muted">{metric.label}</p>
                </div>
                <p
                  className={
                    metric.compact
                      ? "mt-2 text-[20px] font-semibold leading-snug tracking-[-0.015em] text-ink tabular-nums"
                      : "mt-2 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums"
                  }
                >
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="workflow-groups-heading" className="space-y-5">
          <SectionHeading
            id="workflow-groups-heading"
            title="Workflow by student type, request type and Advisor"
            count={loading || error ? undefined : dashboard?.studentCount ?? 0}
            description={dashboard
              ? `${dashboard.itemCount} workflow and request entries across all students. A student may appear in more than one group when multiple actions are active.`
              : undefined}
            actions={ready && dashboard.groups.length > 0 ? (
              <ChipGroup role="group" aria-label="Filter workflow by student type">
                <FilterChip
                  selected={studentTypeFilter === "all"}
                  aria-pressed={studentTypeFilter === "all"}
                  onClick={() => setStudentTypeFilter("all")}
                >
                  All <span className="tabular-nums text-muted">({dashboard.groups.length})</span>
                </FilterChip>
                <FilterChip
                  selected={studentTypeFilter === "advisingStudent"}
                  aria-pressed={studentTypeFilter === "advisingStudent"}
                  onClick={() => setStudentTypeFilter("advisingStudent")}
                >
                  Advising students <span className="tabular-nums text-muted">({advisingGroups.length})</span>
                </FilterChip>
                <FilterChip
                  selected={studentTypeFilter === "normalStudent"}
                  aria-pressed={studentTypeFilter === "normalStudent"}
                  onClick={() => setStudentTypeFilter("normalStudent")}
                >
                  Normal students <span className="tabular-nums text-muted">({normalGroups.length})</span>
                </FilterChip>
              </ChipGroup>
            ) : undefined}
          />

          {loading ? (
            <Alert tone="neutral">Loading current-term workflow and request activity…</Alert>
          ) : error ? (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span>{error}</span>
                <SecondaryButton type="button" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                  Retry
                </SecondaryButton>
              </div>
            </Alert>
          ) : !dashboard?.groups.length ? (
            <EmptyState
              title="No student workflow records"
            >
              Students will appear here when they have a current-term schedule or workflow activity.
            </EmptyState>
          ) : !hasVisibleGroups ? (
            <EmptyState title="No records in this segment">
              No workflow groups are currently active for{" "}
              {studentTypeFilter === "advisingStudent" ? "advising students" : "normal students"}.
            </EmptyState>
          ) : (
            <div className="space-y-8">
              {visibleTypes.map((studentType) => {
                const groups = groupsByStudentType.get(studentType) ?? [];
                if (!groups.length) return null;

                return (
                  <section key={studentType} aria-labelledby={`workflow-${studentType}`}>
                    <SectionHeading
                      id={`workflow-${studentType}`}
                      level="h3"
                      title={STUDENT_TYPE_LABELS[studentType]}
                      count={new Set(groups.flatMap((group) => group.items.map((item) => item.studentId))).size}
                    />
                    <div className="mt-4 space-y-5">
                      {groups.map((group) => (
                        <section
                          key={`${group.requestType}-${group.advisorId ?? "unassigned"}`}
                          aria-labelledby={`group-${studentType}-${group.requestType}-${group.advisorId ?? "none"}`}
                          className="overflow-hidden rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-hover px-5 py-3.5">
                            <h4
                              id={`group-${studentType}-${group.requestType}-${group.advisorId ?? "none"}`}
                              className="text-title-md font-semibold tracking-[-0.011em] text-ink"
                            >
                              {group.requestLabel}
                              <span className="mx-2 font-normal text-muted" aria-hidden="true">·</span>
                              <span className="font-normal text-body">{advisorLabel(group)}</span>
                            </h4>
                            <span className="inline-flex items-center rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-caption font-medium tabular-nums text-muted">
                              {group.items.length} {group.items.length === 1 ? "entry" : "entries"}
                            </span>
                          </div>
                          <div
                            role="region"
                            aria-label={`${STUDENT_TYPE_LABELS[studentType]}, ${group.requestLabel}, ${advisorLabel(group)}`}
                            tabIndex={0}
                            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
                          >
                            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                              <caption className="sr-only">
                                {STUDENT_TYPE_LABELS[studentType]}, {group.requestLabel}, Advisor {advisorLabel(group)}
                              </caption>
                              <thead className="border-b border-hairline bg-canvas text-caption font-semibold text-muted">
                                <tr>
                                  {["Student", "Workflow status", "Blocking step", "Request state", "Last activity"].map((heading) => (
                                    <th key={heading} scope="col" className="px-4 py-3">
                                      {heading}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-hairline">
                                {group.items.map((item) => (
                                  <tr
                                    key={item.id}
                                    className="align-top transition-colors duration-[var(--motion-fast)] hover:bg-[#F7F7FA]"
                                  >
                                    <td className="px-4 py-3.5">
                                      <Link
                                        className="font-semibold text-link hover:underline active:text-link-active focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)] rounded-xs"
                                        href={`/coordinator/students/${encodeURIComponent(item.studentId)}`}
                                      >
                                        {item.fullName}
                                      </Link>
                                      <p className="mt-1 text-caption font-medium text-muted tabular-nums">
                                        {item.studentId}
                                      </p>
                                      <p className="mt-1 max-w-[16rem] truncate text-caption text-muted" title={item.email}>
                                        {item.email}
                                      </p>
                                    </td>
                                    <td className="px-4 py-3.5">
                                      <WorkflowStatusBadge status={item.workflowStatus} />
                                    </td>
                                    <td className="max-w-[18rem] px-4 py-3.5 text-body">
                                      {item.blockingStep ?? <span className="text-muted">No blocking step</span>}
                                    </td>
                                    <td className="px-4 py-3.5">
                                      <StatusBadge
                                        tone={item.requestStatus === "open" || item.requestStatus === "pending" ? "info" : "neutral"}
                                        dot
                                      >
                                        {humanizeLabel(item.requestStatus)}
                                      </StatusBadge>
                                      {item.requestDetails ? (
                                        <p className="mt-2 max-w-[22rem] text-body">{item.requestDetails}</p>
                                      ) : null}
                                      {item.requestId ? (
                                        <p className="mt-1 break-all text-caption text-muted tabular-nums">
                                          Request {item.requestId}
                                        </p>
                                      ) : null}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5 text-caption text-muted tabular-nums">
                                      {item.updatedAt ? formatCairoDateTime(item.updatedAt) : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}
