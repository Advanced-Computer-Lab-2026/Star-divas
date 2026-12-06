/**
 * File overview: Pure, deterministic constraint solver and weighted preference
 * evaluator for Sprint 3 Feature #1 (Smart Auto-Schedule Generator).
 * No database calls or side effects.
 */
import { TIMETABLE_DAYS, type SlotType, type TimetableDay } from "@/constants";
import type { RankedPreference } from "@/types/academicHistory.types";
import type {
  AutoScheduleCandidate,
  AutoScheduleCandidateSlot,
  PreferenceEvaluationItem,
  SolverCourseInput,
  SolverOfferingSlot,
} from "@/types/autoSchedule.types";
import { isTimeOverlapping, timeToMinutes } from "@/utils/slot.utils";

const MAX_BUNDLES_PER_COURSE = 40;
const MAX_SEARCH_NODES = 15_000;
const MAX_COLLECTED_SOLUTIONS = 60;

interface CourseBundle {
  courseCode: string;
  creditHours: number;
  slots: AutoScheduleCandidateSlot[];
  localScore: number;
  signature: string;
}

interface PreparedCourse {
  course: SolverCourseInput;
  bundles: CourseBundle[];
}

export interface GenerateCandidatesInput {
  courses: SolverCourseInput[];
  rankedPreferences: RankedPreference[];
  maxAllowedHours: number;
  fillRemainingHours: boolean;
  maxCandidates?: number;
  /** Keys formatted as `${courseCode}:${slotId}` already held by this student's current draft. */
  studentHeldSlotKeys?: ReadonlySet<string>;
}

export interface GenerateCandidatesOutput {
  candidates: AutoScheduleCandidate[];
  warnings: string[];
}

function slotsClash(
  a: Pick<AutoScheduleCandidateSlot, "day" | "startTime" | "endTime">,
  b: Pick<AutoScheduleCandidateSlot, "day" | "startTime" | "endTime">,
): boolean {
  return a.day === b.day && isTimeOverlapping(a.startTime, a.endTime, b.startTime, b.endTime);
}

function bundleClashesWithAssigned(
  bundle: CourseBundle,
  assigned: readonly AutoScheduleCandidateSlot[],
): boolean {
  for (const newSlot of bundle.slots) {
    for (const existingSlot of assigned) {
      if (slotsClash(newSlot, existingSlot)) {
        return true;
      }
    }
  }
  return false;
}

function toCandidateSlot(
  course: SolverCourseInput,
  slot: SolverOfferingSlot,
): AutoScheduleCandidateSlot {
  return {
    courseCode: course.courseCode,
    courseName: course.courseName,
    slotId: slot.slotId,
    type: slot.type,
    groupNumber: slot.groupNumber,
    day: slot.day,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room,
  };
}

/**
 * Computes total idle gap minutes between the first and last meeting on each
 * campus day, used as a deterministic compactness tie-breaker.
 */
function calculateIdleGapMinutes(slots: readonly AutoScheduleCandidateSlot[]): number {
  const byDay = new Map<TimetableDay, AutoScheduleCandidateSlot[]>();
  for (const slot of slots) {
    const list = byDay.get(slot.day) ?? [];
    list.push(slot);
    byDay.set(slot.day, list);
  }

  let totalGaps = 0;
  for (const daySlots of byDay.values()) {
    if (daySlots.length <= 1) continue;
    const sorted = [...daySlots].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    );
    for (let i = 1; i < sorted.length; i++) {
      const gap = timeToMinutes(sorted[i].startTime) - timeToMinutes(sorted[i - 1].endTime);
      if (gap > 0) totalGaps += gap;
    }
  }
  return totalGaps;
}

function computeCampusDays(slots: readonly AutoScheduleCandidateSlot[]): {
  daysOnCampus: TimetableDay[];
  daysOff: TimetableDay[];
} {
  const occupied = new Set<TimetableDay>(slots.map((slot) => slot.day));
  const daysOnCampus = TIMETABLE_DAYS.filter((day) => occupied.has(day));
  const daysOff = TIMETABLE_DAYS.filter((day) => !occupied.has(day));
  return { daysOnCampus, daysOff };
}

/**
 * Evaluates a candidate's slots against all ranked student preferences.
 * Higher-priority preferences receive linearly higher weights (N down to 1).
 */
export function evaluatePreferences(
  slots: readonly AutoScheduleCandidateSlot[],
  rankedPreferences: readonly RankedPreference[],
): {
  preferenceMatchPercent: number | null;
  satisfiedCount: number;
  applicableCount: number;
  breakdown: PreferenceEvaluationItem[];
} {
  if (rankedPreferences.length === 0) {
    return {
      preferenceMatchPercent: null,
      satisfiedCount: 0,
      applicableCount: 0,
      breakdown: [],
    };
  }

  const ordered = [...rankedPreferences].sort((a, b) => a.priority - b.priority);
  const totalPrefs = ordered.length;
  let totalApplicableWeight = 0;
  let totalEarnedWeight = 0;
  let satisfiedCount = 0;
  let applicableCount = 0;

  const breakdown: PreferenceEvaluationItem[] = ordered.map((pref, index) => {
    const weight = Math.max(1, totalPrefs - index);

    if (pref.kind === "dayOff" || pref.kind === "avoidDay") {
      const day = pref.value;
      const onDay = slots.filter((s) => s.day === day).length;
      const satisfied = onDay === 0;
      const earnedWeight = satisfied ? weight : 0;
      totalApplicableWeight += weight;
      totalEarnedWeight += earnedWeight;
      applicableCount += 1;
      if (satisfied) satisfiedCount += 1;

      return {
        priority: pref.priority,
        kind: pref.kind,
        label: pref.kind === "dayOff" ? `Day off: ${day}` : `Avoid ${day}`,
        status: satisfied ? "satisfied" : "unsatisfied",
        weight,
        earnedWeight,
        detail: satisfied
          ? `No classes scheduled on ${day}`
          : `${onDay} class${onDay === 1 ? "" : "es"} scheduled on ${day}`,
      };
    }

    if (pref.kind === "preferDay") {
      const day = pref.value;
      const onDay = slots.filter((s) => s.day === day).length;
      const satisfied = onDay > 0;
      const earnedWeight = satisfied ? weight : 0;
      totalApplicableWeight += weight;
      totalEarnedWeight += earnedWeight;
      applicableCount += 1;
      if (satisfied) satisfiedCount += 1;

      return {
        priority: pref.priority,
        kind: pref.kind,
        label: `Prefer ${day}`,
        status: satisfied ? "satisfied" : "unsatisfied",
        weight,
        earnedWeight,
        detail: satisfied
          ? `${onDay} class${onDay === 1 ? "" : "es"} scheduled on ${day}`
          : `No classes scheduled on ${day}`,
      };
    }

    if (pref.kind === "avoidTimeRange") {
      const { startTime, endTime } = pref.value;
      const overlapping = slots.filter((s) =>
        isTimeOverlapping(s.startTime, s.endTime, startTime, endTime),
      ).length;
      const satisfied = overlapping === 0;
      const earnedWeight = satisfied ? weight : 0;
      totalApplicableWeight += weight;
      totalEarnedWeight += earnedWeight;
      applicableCount += 1;
      if (satisfied) satisfiedCount += 1;

      return {
        priority: pref.priority,
        kind: pref.kind,
        label: `Avoid ${startTime}–${endTime}`,
        status: satisfied ? "satisfied" : "unsatisfied",
        weight,
        earnedWeight,
        detail: satisfied
          ? `No classes overlap ${startTime}–${endTime}`
          : `${overlapping} class${overlapping === 1 ? "" : "es"} overlap ${startTime}–${endTime}`,
      };
    }

    if (pref.kind === "preferTimeRange") {
      const { startTime, endTime } = pref.value;
      const prefStart = timeToMinutes(startTime);
      const prefEnd = timeToMinutes(endTime);
      const inside = slots.filter(
        (s) => timeToMinutes(s.startTime) >= prefStart && timeToMinutes(s.endTime) <= prefEnd,
      ).length;
      const ratio = slots.length > 0 ? inside / slots.length : 0;
      const satisfied = slots.length > 0 && inside * 2 >= slots.length;
      const earnedWeight = weight * ratio;
      totalApplicableWeight += weight;
      totalEarnedWeight += earnedWeight;
      applicableCount += 1;
      if (satisfied) satisfiedCount += 1;

      return {
        priority: pref.priority,
        kind: pref.kind,
        label: `Prefer ${startTime}–${endTime}`,
        status: satisfied ? "satisfied" : "unsatisfied",
        weight,
        earnedWeight,
        detail: `${inside} of ${slots.length} slot${slots.length === 1 ? "" : "s"} within ${startTime}–${endTime}`,
      };
    }

    if (pref.kind === "preferGroup") {
      const { courseCode, groupNumber } = pref.value;
      if (courseCode) {
        const courseSlots = slots.filter((s) => s.courseCode === courseCode);
        if (courseSlots.length === 0) {
          return {
            priority: pref.priority,
            kind: pref.kind,
            label: `Prefer Group ${groupNumber} (${courseCode})`,
            status: "notApplicable",
            weight,
            earnedWeight: 0,
            detail: `${courseCode} is not in this candidate`,
          };
        }
        const matching = courseSlots.filter((s) => s.groupNumber === groupNumber).length;
        const ratio = matching / courseSlots.length;
        const satisfied = matching * 2 >= courseSlots.length;
        const earnedWeight = weight * ratio;
        totalApplicableWeight += weight;
        totalEarnedWeight += earnedWeight;
        applicableCount += 1;
        if (satisfied) satisfiedCount += 1;

        return {
          priority: pref.priority,
          kind: pref.kind,
          label: `Prefer Group ${groupNumber} (${courseCode})`,
          status: satisfied ? "satisfied" : "unsatisfied",
          weight,
          earnedWeight,
          detail: `${matching} of ${courseSlots.length} ${courseCode} slot${courseSlots.length === 1 ? "" : "s"} in Group ${groupNumber}`,
        };
      }

      const matching = slots.filter((s) => s.groupNumber === groupNumber).length;
      const ratio = slots.length > 0 ? matching / slots.length : 0;
      const satisfied = slots.length > 0 && matching * 2 >= slots.length;
      const earnedWeight = weight * ratio;
      totalApplicableWeight += weight;
      totalEarnedWeight += earnedWeight;
      applicableCount += 1;
      if (satisfied) satisfiedCount += 1;

      return {
        priority: pref.priority,
        kind: pref.kind,
        label: `Prefer Group ${groupNumber}`,
        status: satisfied ? "satisfied" : "unsatisfied",
        weight,
        earnedWeight,
        detail: `${matching} of ${slots.length} slot${slots.length === 1 ? "" : "s"} in Group ${groupNumber}`,
      };
    }

    return {
      priority: pref.priority,
      kind: pref.kind,
      label: String(pref.kind),
      status: "notApplicable",
      weight,
      earnedWeight: 0,
      detail: "Unsupported preference kind",
    };
  });

  const preferenceMatchPercent =
    totalApplicableWeight > 0
      ? Math.round((totalEarnedWeight / totalApplicableWeight) * 100)
      : null;

  return {
    preferenceMatchPercent,
    satisfiedCount,
    applicableCount,
    breakdown,
  };
}

function buildCourseBundles(
  course: SolverCourseInput,
  rankedPreferences: readonly RankedPreference[],
  studentHeldSlotKeys: ReadonlySet<string>,
): { bundles: CourseBundle[]; warning: string | null } {
  if (course.slots.length === 0) {
    return {
      bundles: [],
      warning: `${course.courseCode} has no slots configured in its published offering.`,
    };
  }

  // Group all slots by component type to determine required components
  const byType = new Map<SlotType, SolverOfferingSlot[]>();
  for (const slot of course.slots) {
    const list = byType.get(slot.type) ?? [];
    list.push(slot);
    byType.set(slot.type, list);
  }

  const requiredTypes = [...byType.keys()].sort();
  const availableByType: SolverOfferingSlot[][] = [];

  for (const type of requiredTypes) {
    const available = (byType.get(type) ?? []).filter(
      (slot) =>
        slot.remainingCapacity > 0 ||
        studentHeldSlotKeys.has(`${course.courseCode}:${slot.slotId}`),
    );
    if (available.length === 0) {
      return {
        bundles: [],
        warning: `${course.courseCode} has no remaining seats for its required ${type} component.`,
      };
    }
    availableByType.push(available);
  }

  // Cartesian product across required component types, filtering internal clashes
  const rawBundles: CourseBundle[] = [];
  const chosen: SolverOfferingSlot[] = [];

  function combine(typeIndex: number) {
    if (typeIndex === availableByType.length) {
      const candidateSlots = chosen.map((slot) => toCandidateSlot(course, slot));
      const evalResult = evaluatePreferences(candidateSlots, rankedPreferences);
      const localScore =
        evalResult.preferenceMatchPercent ??
        100 - computeCampusDays(candidateSlots).daysOnCampus.length * 5;
      const signature = candidateSlots
        .map((s) => `${s.courseCode}:${s.slotId}`)
        .sort()
        .join("|");
      rawBundles.push({
        courseCode: course.courseCode,
        creditHours: course.creditHours,
        slots: candidateSlots,
        localScore,
        signature,
      });
      return;
    }

    for (const slot of availableByType[typeIndex]) {
      const clashes = chosen.some(
        (prev) =>
          prev.day === slot.day &&
          isTimeOverlapping(prev.startTime, prev.endTime, slot.startTime, slot.endTime),
      );
      if (clashes) continue;
      chosen.push(slot);
      combine(typeIndex + 1);
      chosen.pop();
    }
  }

  combine(0);

  if (rawBundles.length === 0) {
    return {
      bundles: [],
      warning: `${course.courseCode} has no clash-free combination across its required components.`,
    };
  }

  rawBundles.sort((a, b) => {
    if (b.localScore !== a.localScore) return b.localScore - a.localScore;
    return a.signature.localeCompare(b.signature);
  });

  return {
    bundles: rawBundles.slice(0, MAX_BUNDLES_PER_COURSE),
    warning: null,
  };
}

interface RawSolution {
  courseCodes: string[];
  totalCreditHours: number;
  slots: AutoScheduleCandidateSlot[];
  signature: string;
}

function searchSolutions(
  prepared: PreparedCourse[],
  allowSkippingOptional: boolean,
): RawSolution[] {
  // MRV ordering: mandatory courses first (fewest bundles first), then optional (fewest bundles first)
  const ordered = [...prepared].sort((a, b) => {
    if (a.course.isMandatory !== b.course.isMandatory) {
      return a.course.isMandatory ? -1 : 1;
    }
    if (a.bundles.length !== b.bundles.length) {
      return a.bundles.length - b.bundles.length;
    }
    return a.course.courseCode.localeCompare(b.course.courseCode);
  });

  const solutions = new Map<string, RawSolution>();
  let visitedNodes = 0;
  let bestCourseCount = 0;

  const assignedSlots: AutoScheduleCandidateSlot[] = [];
  const chosenCodes: string[] = [];

  function backtrack(index: number, currentHours: number) {
    if (visitedNodes >= MAX_SEARCH_NODES || solutions.size >= MAX_COLLECTED_SOLUTIONS) {
      return;
    }
    visitedNodes += 1;

    if (index === ordered.length) {
      if (chosenCodes.length === 0) return;
      if (allowSkippingOptional && chosenCodes.length < bestCourseCount) {
        return;
      }
      if (chosenCodes.length > bestCourseCount) {
        bestCourseCount = chosenCodes.length;
      }
      const sortedSlots = [...assignedSlots].sort((a, b) =>
        `${a.courseCode}:${a.slotId}`.localeCompare(`${b.courseCode}:${b.slotId}`),
      );
      const signature = sortedSlots.map((s) => `${s.courseCode}:${s.slotId}`).join("|");
      if (!solutions.has(signature)) {
        solutions.set(signature, {
          courseCodes: [...chosenCodes].sort(),
          totalCreditHours: currentHours,
          slots: sortedSlots,
          signature,
        });
      }
      return;
    }

    // Prune branches that cannot match the best course count found so far in fallback mode
    const remainingCourses = ordered.length - index;
    if (allowSkippingOptional && chosenCodes.length + remainingCourses < bestCourseCount) {
      return;
    }

    const item = ordered[index];
    for (const bundle of item.bundles) {
      if (bundleClashesWithAssigned(bundle, assignedSlots)) continue;

      const prevLen = assignedSlots.length;
      assignedSlots.push(...bundle.slots);
      chosenCodes.push(bundle.courseCode);

      backtrack(index + 1, currentHours + bundle.creditHours);

      chosenCodes.pop();
      assignedSlots.length = prevLen;

      if (visitedNodes >= MAX_SEARCH_NODES || solutions.size >= MAX_COLLECTED_SOLUTIONS) {
        return;
      }
    }

    // In fallback mode, allow skipping non-mandatory courses (or any course if mandatory itself clashes)
    if (allowSkippingOptional && !item.course.isMandatory) {
      backtrack(index + 1, currentHours);
    }
  }

  backtrack(0, 0);

  if (allowSkippingOptional && bestCourseCount > 0) {
    return [...solutions.values()].filter((s) => s.courseCodes.length === bestCourseCount);
  }
  return [...solutions.values()];
}

/**
 * Generates up to `maxCandidates` (default 3) clash-free candidate schedules
 * ranked by weighted Preference Match % and compactness tie-breakers.
 */
export function generateCandidateSchedules(
  input: GenerateCandidatesInput,
): GenerateCandidatesOutput {
  const maxCandidates = Math.min(3, Math.max(1, input.maxCandidates ?? 3));
  const heldKeys = input.studentHeldSlotKeys ?? new Set<string>();
  const warnings: string[] = [];

  // 1. Prioritize which courses enter the solver within maxAllowedHours:
  //    Mandatory -> Already-selected -> Eligible (if fillRemainingHours)
  const mandatory = input.courses
    .filter((c) => c.isMandatory)
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode));
  const alreadySelected = input.courses
    .filter((c) => !c.isMandatory && c.isAlreadySelected)
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode));
  const optionalEligible = input.fillRemainingHours
    ? input.courses
        .filter((c) => !c.isMandatory && !c.isAlreadySelected)
        .sort((a, b) => {
          if (a.earliestPlacementSemester !== b.earliestPlacementSemester) {
            return a.earliestPlacementSemester - b.earliestPlacementSemester;
          }
          return a.courseCode.localeCompare(b.courseCode);
        })
    : [];

  const targetCourses: SolverCourseInput[] = [];
  let budgetedHours = 0;

  for (const course of [...mandatory, ...alreadySelected, ...optionalEligible]) {
    if (budgetedHours + course.creditHours > input.maxAllowedHours) {
      if (course.isMandatory || course.isAlreadySelected) {
        warnings.push(
          `Skipped ${course.courseCode} (${course.creditHours} hrs) because it exceeds the ${input.maxAllowedHours}-hour limit.`,
        );
      }
      continue;
    }
    targetCourses.push(course);
    budgetedHours += course.creditHours;
  }

  if (targetCourses.length === 0) {
    warnings.push("No eligible or selected courses with available credit hours were found to schedule.");
    return { candidates: [], warnings };
  }

  // 2. Build valid slot bundles per course
  const prepared: PreparedCourse[] = [];
  for (const course of targetCourses) {
    const { bundles, warning } = buildCourseBundles(
      course,
      input.rankedPreferences,
      heldKeys,
    );
    if (warning) {
      warnings.push(warning);
      continue;
    }
    prepared.push({ course, bundles });
  }

  if (prepared.length === 0) {
    return { candidates: [], warnings };
  }

  // 3. First attempt: schedule ALL prepared courses clash-free
  let rawSolutions = searchSolutions(prepared, false);

  // 4. Fallback: if an unavoidable clash prevents scheduling every optional course,
  //    find the largest clash-free subset (preserving mandatory courses).
  if (rawSolutions.length === 0 && prepared.some((p) => !p.course.isMandatory)) {
    rawSolutions = searchSolutions(prepared, true);
    if (rawSolutions.length > 0) {
      const scheduledSet = new Set(rawSolutions[0].courseCodes);
      const dropped = prepared
        .map((p) => p.course.courseCode)
        .filter((code) => !scheduledSet.has(code));
      if (dropped.length > 0) {
        warnings.push(
          `Could not fit all courses without timetable clashes; omitted ${dropped.join(", ")} in the clash-free options.`,
        );
      }
    }
  }

  if (rawSolutions.length === 0) {
    warnings.push(
      "No clash-free schedule combination exists for the required courses in this term.",
    );
    return { candidates: [], warnings };
  }

  // 5. Score and rank all discovered solutions
  const scored = rawSolutions.map((solution) => {
    const evaluation = evaluatePreferences(solution.slots, input.rankedPreferences);
    const { daysOnCampus, daysOff } = computeCampusDays(solution.slots);
    const idleGapMinutes = calculateIdleGapMinutes(solution.slots);
    return {
      solution,
      evaluation,
      daysOnCampus,
      daysOff,
      idleGapMinutes,
    };
  });

  scored.sort((a, b) => {
    // 1. More scheduled courses first
    if (b.solution.courseCodes.length !== a.solution.courseCodes.length) {
      return b.solution.courseCodes.length - a.solution.courseCodes.length;
    }
    // 2. Higher preference match % first
    const aPct = a.evaluation.preferenceMatchPercent ?? -1;
    const bPct = b.evaluation.preferenceMatchPercent ?? -1;
    if (bPct !== aPct) return bPct - aPct;
    // 3. More satisfied preferences first
    if (b.evaluation.satisfiedCount !== a.evaluation.satisfiedCount) {
      return b.evaluation.satisfiedCount - a.evaluation.satisfiedCount;
    }
    // 4. Fewer days on campus (more days off)
    if (a.daysOnCampus.length !== b.daysOnCampus.length) {
      return a.daysOnCampus.length - b.daysOnCampus.length;
    }
    // 5. Smaller idle gap minutes between classes
    if (a.idleGapMinutes !== b.idleGapMinutes) {
      return a.idleGapMinutes - b.idleGapMinutes;
    }
    // 6. Deterministic signature tie-breaker
    return a.solution.signature.localeCompare(b.solution.signature);
  });

  const candidates: AutoScheduleCandidate[] = scored
    .slice(0, maxCandidates)
    .map((entry, index) => ({
      candidateId: `candidate-${index + 1}`,
      rank: index + 1,
      preferenceMatchPercent: entry.evaluation.preferenceMatchPercent,
      satisfiedCount: entry.evaluation.satisfiedCount,
      applicableCount: entry.evaluation.applicableCount,
      totalCreditHours: entry.solution.totalCreditHours,
      courseCodes: entry.solution.courseCodes,
      daysOnCampus: entry.daysOnCampus,
      daysOff: entry.daysOff,
      slots: entry.solution.slots,
      preferenceBreakdown: entry.evaluation.breakdown,
    }));

  return { candidates, warnings };
}
