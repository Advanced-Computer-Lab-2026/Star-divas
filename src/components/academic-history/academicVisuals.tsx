/**
 * Shared visuals for Academic history and Transcript: grade badges, the GUC GPA
 * scale, the semester progress strip and the grade-distribution bar.
 * GUC grades: lower GPA is better (0.7 best, 5.0 worst); 3.70 or above is probation.
 */
import React from "react";
import { cx } from "@/utils/classNames";

export const GUC_GPA_BEST = 0.7;
export const GUC_GPA_WORST = 5.0;
export const PROBATION_GPA = 3.7;
export const PROGRAM_SEMESTERS = 10;

export type GradeBand = "A" | "B" | "C" | "D" | "F" | "other";

export function gradeBand(grade: string): GradeBand {
  const letter = grade.trim().toUpperCase();
  if (letter.startsWith("FA") || letter.startsWith("F")) return "F";
  if (letter.startsWith("A")) return "A";
  if (letter.startsWith("B")) return "B";
  if (letter.startsWith("C")) return "C";
  if (letter.startsWith("D")) return "D";
  return "other";
}

export const isPassingGrade = (grade: string) => gradeBand(grade) !== "F";

const BAND_STYLES: Record<GradeBand, { badge: string; bar: string; label: string }> = {
  A: { badge: "border-success-pill-border bg-success-surface text-success", bar: "bg-success", label: "A range" },
  B: { badge: "border-info-pill-border bg-info-surface text-info", bar: "bg-primary", label: "B range" },
  C: { badge: "border-neutral-pill-border bg-neutral-pill-bg text-neutral-pill-text", bar: "bg-secondary", label: "C range" },
  D: { badge: "border-tertiary-fixed-dim bg-tertiary-container text-on-tertiary-container", bar: "bg-tertiary", label: "D range" },
  F: { badge: "border-error-pill-border bg-error-surface text-error", bar: "bg-error", label: "Failed" },
  other: { badge: "border-neutral-pill-border bg-neutral-pill-bg text-neutral-pill-text", bar: "bg-muted", label: "Other" },
};

export function GradeBadge({ grade }: { grade: string }) {
  return (
    <span className={cx("inline-flex min-w-10 items-center justify-center rounded-md border px-2 py-0.5 text-sm font-semibold tabular-nums", BAND_STYLES[gradeBand(grade)].badge)}>
      {grade}
    </span>
  );
}

export function SeasonTag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-caption text-body">{children}</span>;
}

/** Where the GPA sits on the GUC scale, with the probation line marked. */
export function GpaScale({ gpa }: { gpa: number }) {
  const span = GUC_GPA_WORST - GUC_GPA_BEST;
  const position = Math.min(100, Math.max(0, ((gpa - GUC_GPA_BEST) / span) * 100));
  const probationAt = ((PROBATION_GPA - GUC_GPA_BEST) / span) * 100;
  const onProbation = gpa >= PROBATION_GPA;
  return (
    <div className="space-y-2">
      <div className="relative h-2.5" role="img" aria-label={`GPA ${gpa.toFixed(2)} on the GUC scale from ${GUC_GPA_BEST} (best) to ${GUC_GPA_WORST.toFixed(1)}; probation starts at ${PROBATION_GPA.toFixed(2)}.`}>
        <div className="absolute inset-0 flex overflow-hidden rounded-full">
          <div className="h-full bg-success-surface" style={{ width: `${probationAt}%` }} />
          <div className="h-full flex-1 bg-error-surface" />
        </div>
        <div className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-error" style={{ left: `${probationAt}%` }} />
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-primary shadow-[var(--shadow-card)]" style={{ left: `${position}%` }} />
      </div>
      <div className="relative h-4 text-caption text-muted">
        <span className="absolute left-0">{GUC_GPA_BEST} best</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap text-error" style={{ left: `${probationAt}%` }}>{PROBATION_GPA.toFixed(2)} probation</span>
        <span className="absolute right-0">{GUC_GPA_WORST.toFixed(1)}</span>
      </div>
      <p className={cx("text-sm", onProbation ? "text-error" : "text-success")}>
        {onProbation ? "In the probation range" : "In good standing range"}
      </p>
    </div>
  );
}

export function SemesterProgress({ current }: { current: number }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`Semester ${current} of ${PROGRAM_SEMESTERS}`}>
      {Array.from({ length: PROGRAM_SEMESTERS }, (_, index) => (
        <span key={index} className={cx("h-1.5 flex-1 rounded-full", index < current - 1 ? "bg-primary" : index === current - 1 ? "bg-primary/50" : "bg-surface-container-high")} />
      ))}
    </div>
  );
}

/** Stacked bar of grade bands with a small legend. */
export function GradeDistribution({ grades }: { grades: string[] }) {
  const order: GradeBand[] = ["A", "B", "C", "D", "F", "other"];
  const counts = order.map((band) => ({ band, count: grades.filter((grade) => gradeBand(grade) === band).length })).filter((entry) => entry.count > 0);
  if (!grades.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-container-high" role="img"
        aria-label={counts.map((entry) => `${BAND_STYLES[entry.band].label}: ${entry.count}`).join(", ")}>
        {counts.map((entry) => (
          <span key={entry.band} className={BAND_STYLES[entry.band].bar} style={{ width: `${(entry.count / grades.length) * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
        {counts.map((entry) => (
          <li key={entry.band} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx("h-2 w-2 rounded-full", BAND_STYLES[entry.band].bar)} />
            {BAND_STYLES[entry.band].label} · {entry.count}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function initials(name: string): string {
  return name.replace(/^(dr|prof|eng)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

/** Large stat used in the summary cards. */
export function Stat({ label, value, children }: { label: string; value: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-caption text-muted">{label}</p>
      <p className="text-title-lg font-semibold tabular-nums text-ink">{value}</p>
      {children}
    </div>
  );
}
