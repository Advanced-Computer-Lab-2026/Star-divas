"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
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
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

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

  return (
    <PageShell>
      <PageHeader
        kicker="Coordinator workspace"
        title="Pending work"
        description="System-derived workflow status, blocking steps, and requests awaiting action for every student in the current academic term."
        meta={dashboard
          ? dashboard.academicTerm
            ? `${dashboard.academicTerm.season} ${dashboard.academicTerm.academicYear}`
            : "No current academic term"
          : undefined}
      />

      <div className="space-y-section py-section">
        <section aria-labelledby="workflow-groups-heading" className="space-y-4">
          <SectionHeading
            id="workflow-groups-heading"
            title="Workflow by student type, request type and Advisor"
            count={loading || error ? undefined : dashboard?.studentCount ?? 0}
            description={dashboard
              ? `${dashboard.itemCount} workflow and request entries across all students. A student may appear in more than one group when multiple actions are active.`
              : undefined}
          />

          {loading ? (
            <Alert tone="neutral">Loading current-term workflow and request activity…</Alert>
          ) : error ? (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span>{error}</span>
                <SecondaryButton type="button" onClick={() => setReloadKey((key) => key + 1)}>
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
          ) : (
            <div className="space-y-8">
              {(["normalStudent", "advisingStudent"] as const).map((studentType) => {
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
                    <div className="mt-4 space-y-6">
                      {groups.map((group) => (
                        <section
                          key={`${group.requestType}-${group.advisorId ?? "unassigned"}`}
                          aria-labelledby={`group-${studentType}-${group.requestType}-${group.advisorId ?? "none"}`}
                          className="overflow-hidden rounded-md border border-hairline"
                        >
                          <div className="border-b border-hairline bg-surface-soft p-4">
                            <h4
                              id={`group-${studentType}-${group.requestType}-${group.advisorId ?? "none"}`}
                              className="text-base font-medium text-ink"
                            >
                              {group.requestLabel}
                              <span className="mx-2 text-muted" aria-hidden="true">·</span>
                              <span className="font-normal text-body">{advisorLabel(group)}</span>
                            </h4>
                            <p className="mt-1 text-sm text-muted">
                              {group.items.length} {group.items.length === 1 ? "entry" : "entries"}
                            </p>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                              <caption className="sr-only">
                                {STUDENT_TYPE_LABELS[studentType]}, {group.requestLabel}, Advisor {advisorLabel(group)}
                              </caption>
                              <thead className="text-muted">
                                <tr>
                                  {["Student", "Workflow status", "Blocking step", "Request state", "Last activity"].map((heading) => (
                                    <th key={heading} scope="col" className="px-4 py-3 font-medium">
                                      {heading}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-hairline">
                                {group.items.map((item) => (
                                  <tr key={item.id} className="align-top">
                                    <td className="px-4 py-3">
                                      <Link
                                        className="text-link active:text-link-active"
                                        href={`/coordinator/students/${encodeURIComponent(item.studentId)}`}
                                      >
                                        {item.fullName}
                                      </Link>
                                      <p className="mt-1 text-muted">{item.studentId}</p>
                                      <p className="mt-1 max-w-[16rem] truncate text-muted" title={item.email}>
                                        {item.email}
                                      </p>
                                    </td>
                                    <td className="px-4 py-3">
                                      <WorkflowStatusBadge status={item.workflowStatus} />
                                    </td>
                                    <td className="max-w-[18rem] px-4 py-3 text-body">
                                      {item.blockingStep ?? "No blocking step"}
                                    </td>
                                    <td className="px-4 py-3">
                                      <StatusBadge tone={item.requestStatus === "open" || item.requestStatus === "pending" ? "info" : "neutral"}>
                                        {humanizeLabel(item.requestStatus)}
                                      </StatusBadge>
                                      {item.requestDetails ? (
                                        <p className="mt-2 max-w-[22rem] text-body">{item.requestDetails}</p>
                                      ) : null}
                                      {item.requestId ? (
                                        <p className="mt-1 break-all text-muted">Request {item.requestId}</p>
                                      ) : null}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-muted">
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
