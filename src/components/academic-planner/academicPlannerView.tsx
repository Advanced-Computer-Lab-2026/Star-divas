"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import SecondaryButton from "@/components/ui/secondaryButton";
import SelectableTile from "@/components/ui/selectableTile";
import StatusBadge from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import type {
  AcademicRoadmapResponse, RoadmapCourseStatus, RoadmapEdge, RoadmapNode,
  SavedGpaScenario, SimulatorGrade,
} from "@/types/academicPlanner.types";
import { SIMULATOR_GRADES } from "@/types/academicPlanner.types";
import { projectGpa } from "@/utils/academicPlanner.utils";
import { cx } from "@/utils/classNames";

const STATUS: Record<RoadmapCourseStatus, { label: string; classes: string }> = {
  completed: { label: "Completed", classes: "border-success-border bg-success-surface text-success" },
  current: { label: "Current", classes: "border-primary bg-primary-container text-on-primary-container" },
  eligible: { label: "Prerequisites met", classes: "border-info-border bg-info-surface text-info" },
  blocked: { label: "Blocked", classes: "border-hairline bg-surface-soft text-body" },
  failedMandatory: { label: "Failed / mandatory", classes: "border-error-border bg-error-surface text-error" },
};

type EdgeGeometry = RoadmapEdge & { path: string };

function relations(selected: string | null, edges: RoadmapEdge[]) {
  if (!selected) return { upstream: new Set<string>(), downstream: new Set<string>(), related: new Set<string>() };
  const upstream = new Set<string>();
  const downstream = new Set<string>();
  const visit = (code: string, direction: "up" | "down", seen: Set<string>) => {
    for (const edge of edges) {
      const next = direction === "up" && edge.to === code ? edge.from
        : direction === "down" && edge.from === code ? edge.to : null;
      if (next && !seen.has(next)) { seen.add(next); visit(next, direction, seen); }
    }
  };
  visit(selected, "up", upstream);
  visit(selected, "down", downstream);
  return { upstream, downstream, related: new Set([selected, ...upstream, ...downstream]) };
}

function Graph({ nodes, edges }: { nodes: RoadmapNode[]; edges: RoadmapEdge[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [geometry, setGeometry] = useState<EdgeGeometry[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLDivElement>());
  const connection = useMemo(() => relations(selected, edges), [selected, edges]);
  const semesters = [...new Set(nodes.map((node) => node.semester))].sort((a, b) => a - b);
  const selectedNode = nodes.find((node) => node.code === selected) ?? null;

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      const root = content.getBoundingClientRect();
      setGeometry(edges.flatMap((edge) => {
        const from = nodeRefs.current.get(edge.from)?.getBoundingClientRect();
        const to = nodeRefs.current.get(edge.to)?.getBoundingClientRect();
        if (!from || !to) return [];
        const x1 = from.right - root.left;
        const y1 = from.top + from.height / 2 - root.top;
        const x2 = to.left - root.left;
        const y2 = to.top + to.height / 2 - root.top;
        const bend = Math.max(28, (x2 - x1) * 0.48);
        return [{ ...edge, path: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}` }];
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [edges, nodes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" aria-label="Course status legend">
        {(Object.keys(STATUS) as RoadmapCourseStatus[]).map((status) => (
          <span key={status} className={cx("inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium", STATUS[status].classes)}>
            {STATUS[status].label}
          </span>
        ))}
      </div>
      {selectedNode ? (
        <Alert tone="info" title={`${selectedNode.code} · ${selectedNode.title}`}>
          {connection.upstream.size} upstream prerequisite{connection.upstream.size === 1 ? "" : "s"}; {connection.downstream.size} downstream course{connection.downstream.size === 1 ? "" : "s"}. Select it again to clear the path.
        </Alert>
      ) : (
        <p className="text-sm text-muted">Select a course to trace everything it needs and everything it unlocks.</p>
      )}
      <div role="region" aria-label="Scrollable course prerequisite graph" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline bg-canvas focus-visible:ring-[3px] focus-visible:ring-focus-ring">
        <div ref={contentRef} className="relative grid min-w-max grid-flow-col auto-cols-[208px] gap-6 p-6">
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <marker id="roadmap-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
              </marker>
            </defs>
            {geometry.map((edge) => {
              const active = selected && connection.related.has(edge.from) && connection.related.has(edge.to)
                && (edge.from === selected || edge.to === selected || connection.upstream.has(edge.from) || connection.downstream.has(edge.to));
              return <path key={`${edge.from}-${edge.to}`} d={edge.path} fill="none" stroke={active ? "var(--primary)" : "var(--hairline)"} strokeWidth={active ? 2.5 : 1.5} opacity={selected && !active ? 0.25 : 0.9} markerEnd="url(#roadmap-arrow)" />;
            })}
          </svg>
          {semesters.map((semester) => (
            <section key={semester} aria-labelledby={`semester-${semester}`} className="relative z-10 space-y-3">
              <h3 id={`semester-${semester}`} className="sticky left-0 rounded-md bg-surface-container-high px-3 py-2 text-sm font-medium text-ink">Semester {semester}</h3>
              {nodes.filter((node) => node.semester === semester).map((node) => {
                const dim = selected && !connection.related.has(node.code);
                const relation = node.code === selected ? "Selected" : connection.upstream.has(node.code) ? "Prerequisite" : connection.downstream.has(node.code) ? "Downstream" : null;
                return (
                  <div
                    key={node.code}
                    ref={(element) => { if (element) nodeRefs.current.set(node.code, element); else nodeRefs.current.delete(node.code); }}
                    className={cx(dim && "opacity-35")}
                  >
                    <SelectableTile
                      selected={selected === node.code}
                      onClick={() => setSelected((current) => current === node.code ? null : node.code)}
                      className={cx("min-h-28 p-3", STATUS[node.status].classes)}
                    >
                      <span className="flex w-full items-start justify-between gap-2">
                        <span className="font-medium text-current">{node.code}</span>
                        <span className="text-caption tabular-nums">{node.creditHours ?? "—"}h</span>
                      </span>
                      <span className="line-clamp-2 block text-sm text-current">{node.title}</span>
                      <span className="mt-1 block text-caption font-medium">{relation ?? STATUS[node.status].label}{node.grade ? ` · ${node.grade}` : ""}</span>
                    </SelectableTile>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AcademicPlannerView({ studentId, staffView = false, backHref }: {
  studentId: string; staffView?: boolean; backHref?: string;
}) {
  const [roadmap, setRoadmap] = useState<AcademicRoadmapResponse | null>(null);
  const [scenarios, setScenarios] = useState<SavedGpaScenario[]>([]);
  const [grades, setGrades] = useState<Record<string, SimulatorGrade>>({});
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const base = `/api/students/${encodeURIComponent(studentId)}`;
    Promise.all([
      fetch(`${base}/roadmap`, { signal: controller.signal }).then(async (response) => ({ response, result: await response.json().catch(() => null) })),
      fetch(`${base}/gpa-scenarios`, { signal: controller.signal }).then(async (response) => ({ response, result: await response.json().catch(() => null) })),
    ]).then(([roadmapResult, scenarioResult]) => {
      if (!roadmapResult.response.ok) throw new Error(roadmapResult.result?.error || "Academic planner could not be loaded.");
      if (!scenarioResult.response.ok) throw new Error(scenarioResult.result?.error || "Saved scenarios could not be loaded.");
      const data = roadmapResult.result.data as AcademicRoadmapResponse;
      setRoadmap(data);
      setScenarios(scenarioResult.result.data as SavedGpaScenario[]);
      setGrades((current) => Object.keys(current).length ? current : Object.fromEntries(data.simulator.currentCourses.map((course) => [course.code, "B"])));
      setError("");
    }).catch((cause) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Academic planner could not be loaded.");
    });
    return () => controller.abort();
  }, [reload, studentId]);

  const gradeRows = roadmap?.simulator.currentCourses.map((course) => ({ courseCode: course.code, grade: grades[course.code] ?? "B" as SimulatorGrade })) ?? [];
  const projection = roadmap ? projectGpa({
    basisCourses: roadmap.simulator.basisCourses,
    hypotheticalGrades: gradeRows,
    currentCourses: roadmap.simulator.currentCourses,
    nextSemester: roadmap.simulator.nextSemester,
  }) : null;

  const save = async () => {
    if (!name.trim()) { setError("Give this scenario a name before saving."); return; }
    setBusy(true); setError(""); setMessage("");
    const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/gpa-scenarios`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), hypotheticalGrades: gradeRows }),
    });
    const result = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) { setError(result?.error || "The scenario could not be saved."); return; }
    setScenarios(result.data); setMessage(`Saved “${name.trim()}”.`); setName("");
  };

  const remove = async (scenario: SavedGpaScenario) => {
    setBusy(true); setError(""); setMessage("");
    const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/gpa-scenarios?scenarioId=${scenario.id}`, { method: "DELETE" });
    const result = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) { setError(result?.error || "The scenario could not be deleted."); return; }
    setScenarios(result.data); setMessage(`Deleted “${scenario.name}”.`);
  };

  const loadScenario = (scenario: SavedGpaScenario) => {
    setGrades(Object.fromEntries(scenario.hypotheticalGrades.map((row) => [row.courseCode, row.grade])));
    setName(scenario.name);
    setMessage(`Loaded “${scenario.name}”. Change grades or save to update your copy.`);
    document.getElementById("gpa-simulator")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (!roadmap) {
    return <PageShell><PageHeader title="Academic roadmap & GPA lab" back={backHref ? { href: backHref } : undefined} description="Trace course dependencies and test next-term outcomes without changing the official record." />
      <div className="pt-6">{error ? <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span><SecondaryButton onClick={() => setReload((value) => value + 1)}>Retry</SecondaryButton></div></Alert> : <Alert>Loading course paths and GPA data…</Alert>}</div>
    </PageShell>;
  }

  const counts = Object.fromEntries((Object.keys(STATUS) as RoadmapCourseStatus[]).map((status) => [status, roadmap.nodes.filter((node) => node.status === status).length]));
  return (
    <PageShell>
      <PageHeader
        title="Academic roadmap & GPA lab"
        back={backHref ? { href: backHref } : undefined}
        description={staffView ? `${roadmap.student.fullName} · ${roadmap.student.studentId}` : "Trace course dependencies and test next-term outcomes without changing your official record."}
        meta={<span>{roadmap.student.major} · Semester {roadmap.student.currentSemester} · Recorded GPA {roadmap.student.recordedGpa.toFixed(2)}</span>}
      />
      <div className="space-y-section pb-section pt-6">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        <section aria-labelledby="roadmap-heading" className="space-y-4">
          <SectionHeading id="roadmap-heading" title="Course dependency graph" description={`${counts.completed} completed · ${counts.eligible} prerequisites met · ${counts.blocked} blocked. Registration also depends on offerings, season, progression and credit limits.`} />
          <Graph nodes={roadmap.nodes} edges={roadmap.edges} />
        </section>

        <section id="gpa-simulator" aria-labelledby="simulator-heading" className="scroll-mt-24 space-y-4">
          <SectionHeading id="simulator-heading" title="What-if GPA & probation simulator" description="The preview uses the GUC inverted scale: lower is better, and 3.70 or higher means probation." />
          {!roadmap.simulator.currentCourses.length ? <EmptyState title="No current courses to simulate">Current courses must be recorded before a projection can be calculated.</EmptyState> : (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(320px,5fr)]">
              <div className="rounded-md border border-hairline bg-canvas p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  {roadmap.simulator.currentCourses.map((course) => {
                    const id = `grade-${course.code.replace(/\W+/g, "-")}`;
                    return <div key={course.code}>
                      <DropDown id={id} label={`${course.code} · ${course.title}`} value={grades[course.code] ?? "B"} onChange={(event) => setGrades((current) => ({ ...current, [course.code]: event.target.value as SimulatorGrade }))}>
                        {SIMULATOR_GRADES.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                      </DropDown>
                      <p className="mt-1 text-caption text-muted">{course.creditHours} credit hours</p>
                    </div>;
                  })}
                </div>
                <div className="mt-6 border-t border-hairline pt-6">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <TextField id="scenario-name" label="Scenario name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="For example, steady B term" className="min-h-12" />
                    <CreateSomethingButton showIcon={false} label={busy ? "Saving…" : "Save scenario"} isLoading={busy} disabled={!name.trim()} onClick={() => void save()} />
                  </div>
                  <p className="mt-2 text-caption text-muted">Saving stores this preview only. It never changes grades, standing, or registration.</p>
                </div>
              </div>

              {projection ? <aside aria-label="Projected academic outcome" className={cx("rounded-md border p-6", projection.projectedStanding === "probation" ? "border-error-pill-border bg-error-surface text-error" : "border-success-pill-border bg-success-surface text-success")}>
                <p className="text-sm font-medium">Projected cumulative GPA</p>
                <p className="mt-2 text-display-md font-medium tabular-nums">{projection.projectedGpa.toFixed(2)}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusBadge tone={projection.projectedStanding === "probation" ? "error" : "success"} size="md" dot>{projection.projectedStanding === "probation" ? "Probation" : "Good academic standing"}</StatusBadge>
                </div>
                <dl className={cx("mt-6 grid grid-cols-2 gap-6 border-t pt-6", projection.projectedStanding === "probation" ? "border-error-pill-border" : "border-success-pill-border")}>
                  <div><dt className="text-caption">Next-term limit</dt><dd className="mt-1 text-title-lg font-medium tabular-nums">{projection.nextTermAllowance}h</dd></div>
                  <div><dt className="text-caption">Normal limit</dt><dd className="mt-1 text-title-lg font-medium tabular-nums">{projection.standardNextTermAllowance}h</dd></div>
                  <div className="col-span-2"><dt className="text-caption">GPA basis after simulation</dt><dd className="mt-1 text-sm font-medium tabular-nums">{projection.countedHours} graded credit hours</dd></div>
                </dl>
                {projection.projectedStanding === "probation" ? <p className="mt-4 text-sm">The next-term limit is reduced by 25% and rounded up. Probation hours cannot be increased.</p> : <p className="mt-4 text-sm">This projection stays below the 3.70 probation boundary.</p>}
              </aside> : null}
            </div>
          )}
        </section>

        <section aria-labelledby="saved-scenarios-heading" className="space-y-4">
          <SectionHeading id="saved-scenarios-heading" title="Saved scenarios" count={scenarios.length} description="Student and advisor scenarios are shared here; only the person who saved one can delete it." />
          {!scenarios.length ? <EmptyState title="No saved scenarios yet">Choose expected grades above, give the scenario a name, and save it for later comparison.</EmptyState> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {scenarios.map((scenario) => <article key={scenario.id} className="rounded-md border border-hairline bg-canvas p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-medium text-ink">{scenario.name}</h3><p className="mt-1 text-caption text-muted">Saved by {scenario.createdByName}</p></div>
                  <StatusBadge tone={scenario.projectedStanding === "probation" ? "error" : "success"}>{scenario.projectedGpa.toFixed(2)}</StatusBadge>
                </div>
                <p className="mt-4 text-sm text-body">{scenario.hypotheticalGrades.map((row) => `${row.courseCode}: ${row.grade}`).join(" · ")}</p>
                <p className="mt-3 text-sm font-medium text-ink">{scenario.nextTermAllowance} credit hours next term · {scenario.projectedStanding === "probation" ? "Probation" : "Good standing"}</p>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline pt-4">
                  <SecondaryButton size="sm" disabled={busy} onClick={() => loadScenario(scenario)}>Load</SecondaryButton>
                  {scenario.canDelete ? <SecondaryButton size="sm" tone="danger" disabled={busy} onClick={() => void remove(scenario)}>Delete</SecondaryButton> : null}
                </div>
              </article>)}
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}

