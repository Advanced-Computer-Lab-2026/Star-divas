"use client";

/**
 * File overview: Sprint 3 Feature #1 (Smart Auto-Schedule Generator) UI panel
 * inside /advising/students/[studentId]/schedule. Renders compact summary cards
 * (days off + preferences X/Y) that float up and spin 180° in 3D when clicked
 * to reveal the full weekly timetable, detailed preferences, and Apply action.
 */
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import SectionHeading from "@/components/shared/sectionHeading";
import WeeklySchedule from "@/components/student-schedule/weeklySchedule";
import type {
  AutoApplyResponse,
  AutoGenerateResponse,
  AutoScheduleCandidate,
} from "@/types/autoSchedule.types";
import { cx } from "@/utils/classNames";

interface AutoScheduleGeneratorPanelProps {
  studentId: string;
  termId?: string;
}

function SparkleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 2.5L11.8 7.5L16.8 9.3L11.8 11.1L10 16.1L8.2 11.1L3.2 9.3L8.2 7.5L10 2.5Z" />
    </svg>
  );
}

function CloseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5.5 5.5L14.5 14.5" />
      <path d="M14.5 5.5L5.5 14.5" />
    </svg>
  );
}

function SpinnerIcon({ className = "h-4 w-4 animate-spin" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        strokeWidth="3"
      />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4z"
      />
    </svg>
  );
}

function FlipIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 10a6.5 6.5 0 0 1 11.2-4.5L16.5 7.5" />
      <path d="M16.5 3.5v4h-4" />
      <path d="M16.5 10a6.5 6.5 0 0 1-11.2 4.5L3.5 12.5" />
      <path d="M3.5 16.5v-4h4" />
    </svg>
  );
}

function matchTone(percent: number | null): StatusBadgeTone {
  if (percent === null) return "neutral";
  if (percent >= 75) return "success";
  if (percent >= 40) return "info";
  return "error";
}

export default function AutoScheduleGeneratorPanel({
  studentId,
  termId,
}: AutoScheduleGeneratorPanelProps) {
  const searchParams = useSearchParams();
  const activeTermId = searchParams.get("termId") ?? termId ?? "";

  return (
    <AutoScheduleGeneratorContent
      key={`${studentId}:${activeTermId}`}
      studentId={studentId}
      activeTermId={activeTermId}
    />
  );
}

const STANDARD_GUC_START_TIMES = ["08:15", "10:00", "12:00", "14:00", "16:00"] as const;

type ModalPhase = "opening" | "landed" | "closing";

function AutoScheduleGeneratorContent({
  studentId,
  activeTermId,
}: {
  studentId: string;
  activeTermId: string;
}) {
  const [fillRemainingHours, setFillRemainingHours] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<AutoApplyResponse | null>(null);
  const [result, setResult] = useState<AutoGenerateResponse | null>(null);
  const [drawerHeight, setDrawerHeight] = useState<string>("0px");
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [buttonMode, setButtonMode] = useState<"generate" | "dismiss">("generate");
  const [isButtonFading, setIsButtonFading] = useState(false);
  const [inspectedCandidateId, setInspectedCandidateId] = useState<string | null>(null);
  const [modalPhase, setModalPhase] = useState<ModalPhase>("opening");
  const [flipOrigin, setFlipOrigin] = useState<{
    x: number;
    y: number;
    scale: number;
    width: number;
    height: number;
  }>({
    x: 0,
    y: 24,
    scale: 0.36,
    width: 360,
    height: 230,
  });
  const closeTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const buttonSwapTimerRef = useRef<number | null>(null);
  const drawerContentRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  function swapButtonMode(nextMode: "generate" | "dismiss", onSwapped?: () => void) {
    if (buttonSwapTimerRef.current !== null) {
      window.clearTimeout(buttonSwapTimerRef.current);
      buttonSwapTimerRef.current = null;
    }
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setButtonMode(nextMode);
      setIsButtonFading(false);
      onSwapped?.();
      return;
    }
    setIsButtonFading(true);
    buttonSwapTimerRef.current = window.setTimeout(() => {
      setButtonMode(nextMode);
      onSwapped?.();
      setIsButtonFading(false);
      buttonSwapTimerRef.current = null;
    }, 200);
  }

  const inspectedCandidate: AutoScheduleCandidate | null =
    result?.candidates.find((c) => c.candidateId === inspectedCandidateId) ?? null;

  function measureCardOrigin(el: HTMLButtonElement) {
    const rect = el.getBoundingClientRect();
    const targetWidth = Math.min(window.innerWidth * 0.96, 1312);
    const fromX = rect.left + rect.width / 2 - window.innerWidth / 2;
    const fromY = rect.top + rect.height / 2 - window.innerHeight / 2;
    const fromScale = Math.max(0.24, Math.min(0.48, rect.width / targetWidth));
    return {
      x: Number(fromX.toFixed(2)),
      y: Number(fromY.toFixed(2)),
      scale: Number(fromScale.toFixed(4)),
      width: Number(rect.width.toFixed(2)),
      height: Number(rect.height.toFixed(2)),
    };
  }

  function openCandidate(candidateId: string, event: MouseEvent<HTMLButtonElement>) {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setFlipOrigin(measureCardOrigin(event.currentTarget));

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setModalPhase(reducedMotion ? "landed" : "opening");
    setInspectedCandidateId(candidateId);
  }

  function closeCandidate() {
    if (!inspectedCandidateId || modalPhase === "closing") return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setInspectedCandidateId(null);
      return;
    }
    // Re-measure the unhovered resting slot so the landing aligns down to the sub-pixel
    const slotEl = cardRefs.current.get(inspectedCandidateId);
    if (slotEl) {
      setFlipOrigin(measureCardOrigin(slotEl));
    }
    setModalPhase("closing");
    // Safety fallback in case animationend is interrupted; primary unmount is onAnimationEnd
    closeTimerRef.current = window.setTimeout(() => {
      setInspectedCandidateId(null);
      setModalPhase("opening");
      closeTimerRef.current = null;
    }, 820);
  }

  useEffect(() => {
    if (!inspectedCandidateId) return;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isApplying) {
        closeCandidate();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  function dismissOptions() {
    if (!result || !isOptionsOpen) return;
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setInspectedCandidateId(null);
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setIsOptionsOpen(false);
      setDrawerHeight("0px");
      setResult(null);
      return;
    }
    // Lock current pixel height first so CSS can smoothly transition from px -> 0px
    const currentH = drawerContentRef.current?.scrollHeight ?? 0;
    setDrawerHeight(`${currentH}px`);
    swapButtonMode("generate");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsOptionsOpen(false);
        setDrawerHeight("0px");
      });
    });
    dismissTimerRef.current = window.setTimeout(() => {
      setResult(null);
      dismissTimerRef.current = null;
    }, 680);
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      if (buttonSwapTimerRef.current !== null) {
        window.clearTimeout(buttonSwapTimerRef.current);
      }
    };
  }, []);

  async function handleGenerate() {
    if (!activeTermId) {
      setErrorMessage("Select an academic term before generating schedule candidates.");
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setApplySuccess(null);
    setInspectedCandidateId(null);
    setModalPhase("opening");

    try {
      const response = await fetch(
        `/api/advising/students/${encodeURIComponent(studentId)}/schedule/auto-generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            termId: activeTermId,
            fillRemainingHours,
            maxCandidates: 3,
          }),
        },
      );

      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }

      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success || !json?.data) {
        throw new Error(json?.error ?? "Unable to auto-generate schedule candidates.");
      }

      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      const nextData = json.data as AutoGenerateResponse;
      setDrawerHeight("0px");
      setIsOptionsOpen(false);
      setResult(nextData);
      swapButtonMode("dismiss", () => setIsGenerating(false));
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const targetH = drawerContentRef.current?.scrollHeight ?? 0;
          setDrawerHeight(`${targetH}px`);
          setIsOptionsOpen(true);
        });
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to auto-generate schedule candidates.",
      );
      setIsGenerating(false);
    }
  }

  async function handleApply(candidate: AutoScheduleCandidate) {
    if (!activeTermId) return;

    setIsApplying(true);
    setErrorMessage(null);
    setApplySuccess(null);

    try {
      const response = await fetch(
        `/api/advising/students/${encodeURIComponent(studentId)}/schedule/auto-apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            termId: activeTermId,
            courseCodes: candidate.courseCodes,
            assignedSlots: candidate.slots.map((slot) => ({
              courseCode: slot.courseCode,
              slotId: slot.slotId,
            })),
            candidateRank: candidate.rank,
            preferenceMatchPercent: candidate.preferenceMatchPercent,
            satisfiedCount: candidate.satisfiedCount,
            applicableCount: candidate.applicableCount,
          }),
        },
      );

      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }

      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success || !json?.data) {
        throw new Error(json?.error ?? "Unable to apply the selected candidate schedule.");
      }

      const applied = json.data as AutoApplyResponse;
      setApplySuccess(applied);
      setInspectedCandidateId(null);
      setModalPhase("opening");
      setIsOptionsOpen(false);
      setDrawerHeight("0px");
      setButtonMode("generate");
      setIsButtonFading(false);
      setResult(null);
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to apply the selected candidate schedule.",
      );
    } finally {
      setIsApplying(false);
    }
  }

  return (
    <>
    <section
      aria-labelledby="auto-schedule-heading"
      className="rounded-md border border-hairline bg-canvas p-4 md:p-6"
    >
      <div className="space-y-5">
      <SectionHeading
        id="auto-schedule-heading"
        title="Smart Auto-Schedule Generator"
        description="Generate up to 3 clash-free options ranked by student preferences. Click any option card to flip it over and inspect its full timetable."
        actions={
          <button
            type="button"
            disabled={!activeTermId || isApplying}
            aria-busy={isGenerating || undefined}
            onClick={() => {
              if (isGenerating || isButtonFading) return;
              if (buttonMode === "dismiss") dismissOptions();
              else handleGenerate();
            }}
            className={cx(
              "inline-flex min-h-12 min-w-[13.5rem] items-center justify-center gap-2 rounded-md border px-5 py-3 text-[15px] font-semibold leading-none",
              "cursor-pointer select-none transition-opacity duration-200 ease-out",
              "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring focus-visible:ring-offset-2",
              "disabled:cursor-not-allowed disabled:opacity-45",
              (isGenerating || isButtonFading) && "pointer-events-none",
              isButtonFading ? "opacity-0" : "opacity-100",
              buttonMode === "dismiss"
                ? "border-hairline bg-surface-soft text-ink hover:bg-surface-hover active:scale-[0.985]"
                : "border-transparent bg-primary text-on-primary shadow-[var(--shadow-card)] hover:bg-primary-active active:scale-[0.985]",
            )}
          >
            {buttonMode === "dismiss" ? (
              <>
                <CloseIcon className="h-4 w-4" />
                <span>Dismiss options</span>
              </>
            ) : isGenerating ? (
              <>
                <SpinnerIcon className="h-4 w-4 animate-spin" />
                <span>Generating…</span>
              </>
            ) : (
              <>
                <SparkleIcon className="h-4 w-4" />
                <span>Auto-Generate Draft</span>
              </>
            )}
          </button>
        }
      />

      <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-hairline accent-[var(--primary)]"
          checked={fillRemainingHours}
          onChange={(event) => setFillRemainingHours(event.target.checked)}
          disabled={isGenerating || isApplying}
        />
        <span>Auto-fill remaining credit hours with eligible courses</span>
      </label>

      {errorMessage ? (
        <Alert tone="error" title="Auto-schedule could not complete">
          {errorMessage}
        </Alert>
      ) : null}

      {applySuccess ? (
        <Alert tone="success" title="Draft schedule applied">
          Applied Option {applySuccess.autoScheduleSummary.candidateRank} (
          {applySuccess.selectedCourses.length} course
          {applySuccess.selectedCourses.length === 1 ? "" : "s"},{" "}
          {applySuccess.totalCreditHours} credit hrs,{" "}
          {applySuccess.assignedSlotsCount} assigned slot
          {applySuccess.assignedSlotsCount === 1 ? "" : "s"}
          {applySuccess.autoScheduleSummary.preferenceMatchPercent !== null
            ? ` · ${applySuccess.autoScheduleSummary.preferenceMatchPercent}% preference match`
            : ""}
          ). Seat capacities and the weekly timetable have been updated.
        </Alert>
      ) : null}

      </div>

      <div
        className="auto-schedule-drawer"
        style={{
          height: result ? drawerHeight : "0px",
          opacity: result && isOptionsOpen ? 1 : 0,
        }}
        onTransitionEnd={(event) => {
          if (
            event.target === event.currentTarget &&
            event.propertyName === "height" &&
            isOptionsOpen
          ) {
            setDrawerHeight("auto");
          }
        }}
      >
        <div ref={drawerContentRef}>
          {result ? (
            <div className="space-y-5 px-0.5 pt-5 pb-1.5 -mx-0.5">
              {result.warnings.length > 0 ? (
                <Alert tone="info" title="Solver notes">
                  <ul className="list-disc space-y-1 pl-5">
                    {result.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </Alert>
              ) : null}

              {result.candidates.length === 0 ? (
                <EmptyState title="No clash-free options found">
                  Check the solver notes above or adjust the student&apos;s selected courses and offering capacities.
                </EmptyState>
              ) : (
                <div
                  className="grid gap-4 md:grid-cols-3"
                  role="list"
                  aria-label="Generated schedule candidates"
                >
                  {result.candidates.map((candidate) => (
                    <button
                      key={candidate.candidateId}
                      ref={(el) => {
                        if (el) cardRefs.current.set(candidate.candidateId, el);
                        else cardRefs.current.delete(candidate.candidateId);
                      }}
                      type="button"
                      role="listitem"
                      onClick={(event) => openCandidate(candidate.candidateId, event)}
                      className={cx(
                        "group flex flex-col justify-between gap-4 rounded-xl border border-hairline bg-surface-soft p-5 text-left transition-[transform,border-color,background-color,box-shadow] duration-200",
                        "hover:-translate-y-1 hover:border-[var(--primary)] hover:bg-canvas hover:shadow-[var(--shadow-segment)]",
                        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                        inspectedCandidateId === candidate.candidateId && "pointer-events-none invisible",
                      )}
                    >
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-semibold text-ink">
                              Option {candidate.rank}
                            </span>
                            {candidate.rank === 1 ? (
                              <StatusBadge tone="info" size="sm">
                                Best match
                              </StatusBadge>
                            ) : null}
                          </div>
                          <StatusBadge
                            tone={matchTone(candidate.preferenceMatchPercent)}
                            size="sm"
                          >
                            {candidate.preferenceMatchPercent !== null
                              ? `${candidate.preferenceMatchPercent}% match`
                              : "No preferences"}
                          </StatusBadge>
                        </div>

                        <dl className="space-y-2.5 text-sm">
                          <div className="flex items-baseline justify-between gap-3">
                            <dt className="text-muted">Days off</dt>
                            <dd className="text-right font-medium text-ink">
                              {candidate.daysOff.length > 0
                                ? candidate.daysOff.join(", ")
                                : "None"}
                            </dd>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <dt className="text-muted">Preferences</dt>
                            <dd className="text-right font-medium text-ink">
                              {candidate.applicableCount > 0
                                ? `${candidate.satisfiedCount} / ${candidate.applicableCount} met`
                                : "None set"}
                            </dd>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <dt className="text-muted">Load</dt>
                            <dd className="text-right font-medium text-ink">
                              {candidate.totalCreditHours} hrs · {candidate.courseCodes.length} course
                              {candidate.courseCodes.length === 1 ? "" : "s"}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="flex items-center justify-between border-t border-hairline pt-3 text-caption font-medium text-[var(--primary)]">
                        <span>Flip to inspect schedule</span>
                        <FlipIcon className="h-4 w-4 transition-transform duration-200 group-hover:rotate-180" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>

      {inspectedCandidate && result && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="flipped-candidate-title"
              onClick={(event) => {
                if (event.target === event.currentTarget && !isApplying) {
                  closeCandidate();
                }
              }}
            >
              {/* Separate sibling backdrop so its fade never changes the spinning card's opacity */}
              <div
                aria-hidden="true"
                className="auto-schedule-backdrop fixed inset-0 bg-[var(--page-canvas)]/60 backdrop-blur-sm"
                data-state={modalPhase === "closing" ? "closing" : "open"}
                onClick={() => {
                  if (!isApplying) closeCandidate();
                }}
              />

              <div
                className="auto-schedule-flip-scene relative z-10 w-full max-w-[min(96vw,82rem)]"
                data-phase={modalPhase}
              >
            <div
              className="auto-schedule-flip-card w-full"
              data-phase={modalPhase}
              style={
                {
                  "--flip-from-x": `${flipOrigin.x}px`,
                  "--flip-from-y": `${flipOrigin.y}px`,
                  "--flip-from-scale": flipOrigin.scale,
                } as CSSProperties
              }
              onAnimationEnd={(event) => {
                if (event.target !== event.currentTarget) return;
                if (modalPhase === "opening") {
                  setModalPhase("landed");
                } else if (modalPhase === "closing") {
                  if (closeTimerRef.current !== null) {
                    window.clearTimeout(closeTimerRef.current);
                    closeTimerRef.current = null;
                  }
                  setInspectedCandidateId(null);
                  setModalPhase("opening");
                }
              }}
            >
              {/* Physical front face matching the exact clicked card so its info spins seamlessly */}
              <div
                aria-hidden="true"
                className="auto-schedule-flip-face auto-schedule-flip-face-front pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div
                  className="auto-schedule-front-surface flex flex-col justify-between gap-4 rounded-xl border border-[var(--primary)] bg-canvas p-5 text-left shadow-[var(--shadow-popover)]"
                  style={{
                    width: `${flipOrigin.width}px`,
                    height: `${flipOrigin.height}px`,
                    transform: `scale(${(1 / flipOrigin.scale).toFixed(4)})`,
                  }}
                >
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-semibold text-ink">
                          Option {inspectedCandidate.rank}
                        </span>
                        {inspectedCandidate.rank === 1 ? (
                          <StatusBadge tone="info" size="sm">
                            Best match
                          </StatusBadge>
                        ) : null}
                      </div>
                      <StatusBadge
                        tone={matchTone(inspectedCandidate.preferenceMatchPercent)}
                        size="sm"
                      >
                        {inspectedCandidate.preferenceMatchPercent !== null
                          ? `${inspectedCandidate.preferenceMatchPercent}% match`
                          : "No preferences"}
                      </StatusBadge>
                    </div>

                    <dl className="space-y-2.5 text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-muted">Days off</dt>
                        <dd className="text-right font-medium text-ink">
                          {inspectedCandidate.daysOff.length > 0
                            ? inspectedCandidate.daysOff.join(", ")
                            : "None"}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-muted">Preferences</dt>
                        <dd className="text-right font-medium text-ink">
                          {inspectedCandidate.applicableCount > 0
                            ? `${inspectedCandidate.satisfiedCount} / ${inspectedCandidate.applicableCount} met`
                            : "None set"}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-muted">Load</dt>
                        <dd className="text-right font-medium text-ink">
                          {inspectedCandidate.totalCreditHours} hrs · {inspectedCandidate.courseCodes.length} course
                          {inspectedCandidate.courseCodes.length === 1 ? "" : "s"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex items-center justify-between border-t border-hairline pt-3 text-caption font-medium text-[var(--primary)]">
                    <span>Flip to inspect schedule</span>
                    <FlipIcon className="h-4 w-4" />
                  </div>
                </div>
              </div>

              {/* Back face: keep overflow-y-auto on inner wrapper so preserve-3d never flattens */}
              <div className="auto-schedule-flip-face auto-schedule-flip-face-back rounded-2xl border border-hairline bg-canvas shadow-[var(--shadow-popover)]">
                <div className="max-h-[94vh] space-y-3.5 overflow-y-auto rounded-2xl p-4 md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3
                        id="flipped-candidate-title"
                        className="text-title-lg font-semibold text-ink"
                      >
                        Option {inspectedCandidate.rank}
                      </h3>
                      {inspectedCandidate.rank === 1 ? (
                        <StatusBadge tone="info" size="sm">
                          Best match
                        </StatusBadge>
                      ) : null}
                      <StatusBadge
                        tone={matchTone(inspectedCandidate.preferenceMatchPercent)}
                        size="sm"
                      >
                        {inspectedCandidate.preferenceMatchPercent !== null
                          ? `${inspectedCandidate.preferenceMatchPercent}% match`
                          : "No preferences set"}
                      </StatusBadge>
                      <span className="text-sm text-muted">
                        {inspectedCandidate.totalCreditHours} hrs ·{" "}
                        {inspectedCandidate.courseCodes.length} course
                        {inspectedCandidate.courseCodes.length === 1 ? "" : "s"} · Days off:{" "}
                        <span className="font-medium text-ink">
                          {inspectedCandidate.daysOff.length > 0
                            ? inspectedCandidate.daysOff.join(", ")
                            : "None"}
                        </span>
                      </span>
                    </div>

                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={closeCandidate}
                      disabled={isApplying}
                    >
                      Flip back
                    </SecondaryButton>
                  </div>

                  {/* Compact detailed preferences strip */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-caption font-semibold text-muted">
                      Preferences
                      {inspectedCandidate.applicableCount > 0
                        ? ` (${inspectedCandidate.satisfiedCount}/${inspectedCandidate.applicableCount}):`
                        : ":"}
                    </span>
                    {inspectedCandidate.preferenceBreakdown.length > 0 ? (
                      inspectedCandidate.preferenceBreakdown.map((item) => (
                        <StatusBadge
                          key={`${item.priority}-${item.kind}-${item.label}`}
                          size="sm"
                          tone={
                            item.status === "satisfied"
                              ? "success"
                              : item.status === "unsatisfied"
                                ? "error"
                                : "neutral"
                          }
                        >
                          #{item.priority} {item.label} ·{" "}
                          {item.status === "satisfied"
                            ? "Met"
                            : item.status === "unsatisfied"
                              ? "Missed"
                              : "N/A"}
                        </StatusBadge>
                      ))
                    ) : (
                      <span className="text-caption text-muted">
                        No ranked preferences saved for this term — ranked by fewest campus days and smallest gaps.
                      </span>
                    )}
                  </div>

                  {/* Full weekly timetable */}
                  <WeeklySchedule
                    slots={inspectedCandidate.slots}
                    extraStartTimes={STANDARD_GUC_START_TIMES}
                    title={null}
                    headingId="auto-schedule-preview-title"
                    regionLabel="Auto-generated candidate weekly schedule preview"
                  />

                  {result.existingAssignedSlotsCount > 0 ? (
                    <Alert tone="info" title="Replacing existing draft slots">
                      This student&apos;s draft currently has {result.existingAssignedSlotsCount}{" "}
                      assigned slot{result.existingAssignedSlotsCount === 1 ? "" : "s"}. Applying
                      Option {inspectedCandidate.rank} will atomically release replaced seats and
                      reserve the new slots in one transaction.
                    </Alert>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-hairline pt-3">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={closeCandidate}
                      disabled={isApplying}
                    >
                      Flip back
                    </SecondaryButton>
                    <CreateSomethingButton
                      type="button"
                      showIcon={false}
                      label={
                        isApplying
                          ? "Applying to draft…"
                          : `Apply Option ${inspectedCandidate.rank} to draft`
                      }
                      isLoading={isApplying}
                      disabled={isApplying}
                      onClick={() => handleApply(inspectedCandidate)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
            document.body,
          )
        : null}
    </>
  );
}
