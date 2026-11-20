import { TERM_SEASONS, normalizeCourseOfferingSeasons } from "@/constants";
import type { GraduationContext, GraduationPlan, GraduationSnapshot, GraduationTerm, PlannedTerm } from "@/types/graduation.types";
import { cairoDateString } from "./termDates";

export function remainingGraduationCodes(snapshot: GraduationSnapshot): string[] {
  const record = snapshot.student?.academicRecord;
  return [...new Set([...(record?.remaining ?? []), ...(record?.failed ?? []), ...(record?.unattended ?? [])])];
}

export function standardGraduationHours(semester: number, probation: boolean): number {
  const hours = semester <= 4 ? 34 : semester <= 6 ? 30 : semester === 7 ? 28 : 24;
  return probation ? Math.ceil(hours * 0.75) : hours;
}

/** The next occurrence of each of the three seasons; configured gaps are never skipped. */
export function graduationWindow(snapshot: Pick<GraduationSnapshot, "terms">, now: Date, startId?: string) {
  const today = cairoDateString(now);
  const sorted = [...snapshot.terms].sort((a, b) => a.termStart.localeCompare(b.termStart));
  // Graduation planning follows academic dates, independently of schedule-advising deadlines.
  const first = startId ? sorted.find(term => term.id === startId) : sorted.find(term => term.termEnd >= today);
  if (!first) return { terms: [] as GraduationTerm[], issues: ["Configure the next advising term before creating a graduation plan."] };
  let year = Number(first.academicYear.slice(0, 4));
  let index = TERM_SEASONS.indexOf(first.season);
  const terms: GraduationTerm[] = [], issues: string[] = [];
  if (first.termEnd < today) issues.push("This planning window has expired. Create a new draft for the next three seasons.");
  for (let offset = 0; offset < 3; offset++) {
    const academicYear = `${year}/${year + 1}`;
    const season = TERM_SEASONS[index];
    const term = sorted.find(item => item.academicYear === academicYear && item.season === season);
    if (term) terms.push(term);
    else issues.push(`Configure ${season} ${academicYear} to complete the one-year planning window.`);
    index++;
    if (index === 3) { index = 0; year++; }
  }
  const anniversary = new Date(`${first.termStart}T00:00:00Z`);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
  if (terms.some((term, offset) => term.termEnd >= anniversary.toISOString().slice(0, 10) || (offset > 0 && term.termStart <= terms[offset - 1].termEnd))) {
    issues.push("The three terms must be chronological, non-overlapping and finish within one year of the first term's start.");
  }
  return { terms, issues };
}

export function graduationContext(snapshot: GraduationSnapshot, now: Date, startId?: string): GraduationContext {
  const window = graduationWindow(snapshot, now, startId);
  const student = snapshot.student!;
  const probation = student.gpa >= 3.7 || student.academicStanding === "probation";
  const today = cairoDateString(now);
  const reference = [...snapshot.terms].filter(term => term.termStart <= today).sort((a, b) => b.termStart.localeCompare(a.termStart))[0];
  let semester = student.currentSemester;
  const first = window.terms[0];
  if (reference && first && first.termStart !== reference.termStart) {
    const lower = first.termStart < reference.termStart ? first.termStart : reference.termStart;
    const upper = first.termStart > reference.termStart ? first.termStart : reference.termStart;
    const steps = snapshot.terms.filter(term => term.season !== "Summer" && term.termStart > lower && term.termStart <= upper).length;
    semester += first.termStart > reference.termStart ? steps : -steps;
  }
  const terms = window.terms.map((term, index) => {
    if (index > 0 && term.season !== "Summer") semester++;
    const standard = standardGraduationHours(semester, probation);
    const approved = probation ? 0 : Math.max(0, ...snapshot.approvals.filter(item => item.term === term.id).map(item => item.requestedHours));
    return { ...term, standardCreditLimit: standard, creditLimit: Math.min(34, standard + approved) };
  });
  const codes = remainingGraduationCodes(snapshot);
  const courses = codes.map(code => {
    const course = snapshot.courses.find(item => item.code === code) ?? { code, title: "Catalogue entry missing", creditHours: null, prerequisites: [], offeringSeasons: [] };
    const seasons = normalizeCourseOfferingSeasons(course.offeringSeasons);
    return { ...course, _id: course._id ? String(course._id) : undefined, availableTerms: terms.filter(term =>
      (term.season === "Summer" ? seasons.some(season => season.startsWith("Summer")) : seasons.includes(term.season)) &&
      snapshot.published.some(offering => offering.term === term.id && offering.courseCode === code)
    ).map(term => term.id) };
  });
  const { academicRecord: _record, ...summary } = student;
  void _record;
  const passedCourseCodes = student.academicRecord.completed.filter(attempt => !codes.includes(attempt.code) && !["F", "FA", "FAIL", "FAILED", "ABS", "W", "I"].includes(attempt.grade.trim().toUpperCase())).map(attempt => attempt.code);
  return { student: summary, passedCourseCodes, failedCourseCodes: [...new Set(student.academicRecord.failed ?? [])].filter(code => codes.includes(code)), courses, terms, exitExams: snapshot.exits, issues: window.issues };
}

/** Drafts may retain invalid placements; finalization rechecks every rule against live data. */
export function graduationIssues(snapshot: GraduationSnapshot, context: GraduationContext, plan: Pick<GraduationPlan, "terms" | "exitExamRequestId">): string[] {
  const issues = [...context.issues];
  const remaining = new Set(context.courses.map(course => course.code));
  const failed = [...new Set(snapshot.student!.academicRecord.failed ?? [])].filter(code => remaining.has(code));
  const placements = new Map<string, number>();
  const exit = plan.exitExamRequestId ? snapshot.exits.find(item => item.id === plan.exitExamRequestId) : undefined;
  const validExit = exit && exit.status === "approved" && exit.studentId === context.student.studentId && failed.length === 1 && failed[0] === exit.courseCode && exit.term === context.terms[0]?.id;
  if (plan.exitExamRequestId && !validExit) issues.push("The exit exam must be approved for this student's single remaining failed course and planning window.");
  for (const planned of plan.terms) {
    const index = context.terms.findIndex(term => term.id === planned.term);
    if (index < 0) { issues.push("A selected term is outside the next three seasons."); continue; }
    let hours = 0;
    for (const code of planned.courses) {
      if (placements.has(code)) issues.push(`${code} is assigned more than once.`);
      placements.set(code, index);
      const course = context.courses.find(item => item.code === code);
      if (!course) { issues.push(`${code} is not a remaining course.`); continue; }
      if (!course.creditHours || !Number.isFinite(course.creditHours)) issues.push(`${code} needs valid catalogue credit hours.`);
      else hours += course.creditHours;
      if (!course.availableTerms.includes(planned.term)) issues.push(`${code} needs a published offering in ${planned.season} ${planned.academicYear} and a matching offering season.`);
      if (validExit && exit.courseCode === code) issues.push(`${code} cannot be assigned to a term and replaced by an exit exam.`);
    }
    const term = context.terms[index];
    if (hours > term.creditLimit) issues.push(`${term.season} ${term.academicYear} has ${hours} hours; the approved limit is ${term.creditLimit}.`);
    if (hours > term.standardCreditLimit && !snapshot.approvals.some(approval => approval.term === term.id &&
      approval.requestedHours >= hours - term.standardCreditLimit && approval.courses.length > 0 &&
      approval.courses.every(code => planned.courses.includes(code)))) {
      issues.push(`${term.season} ${term.academicYear} needs an extra-hours approval covering the selected additional courses.`);
    }
  }
  const passed = new Set(snapshot.student!.academicRecord.completed.filter(attempt => !remaining.has(attempt.code) && !["F", "FA", "FAIL", "FAILED", "ABS", "W", "I"].includes(attempt.grade.trim().toUpperCase())).map(attempt => attempt.code));
  for (const code of remaining) {
    if (!placements.has(code) && !(validExit && exit.courseCode === code)) issues.push(`Assign ${code} to a term before submitting.`);
  }
  for (const [code, index] of placements) {
    const course = context.courses.find(item => item.code === code);
    for (const prerequisite of course?.prerequisites ?? []) {
      if (!passed.has(prerequisite) && !(placements.has(prerequisite) && placements.get(prerequisite)! < index)) {
        issues.push(`${code} requires ${prerequisite} to be passed or planned in an earlier term.`);
      }
    }
  }
  return [...new Set(issues)];
}

export function plannedGraduationTerms(context: GraduationContext, input: { term: string; courses: string[] }[]): PlannedTerm[] {
  return context.terms.map(term => {
    const courses = input.find(item => item.term === term.id)?.courses ?? [];
    return { term: term.id, academicYear: term.academicYear, season: term.season, courses,
      termHours: courses.reduce((sum, code) => sum + (context.courses.find(course => course.code === code)?.creditHours ?? 0), 0) };
  });
}

/** Check published term availability, credit capacity and prerequisite dates before applying a selection. */
export function graduationSelectionIssue(context: GraduationContext, assignments: Record<string, string>, courseCode: string, termId: string): string | null {
  const term = context.terms.find(item => item.id === termId);
  const course = context.courses.find(item => item.code === courseCode);
  if (!course || (termId && !term)) return "Choose a valid course and term.";
  if (term && !course.availableTerms.includes(term.id)) {
    const available = context.terms.filter(item => course.availableTerms.includes(item.id)).map(item => `${item.season} ${item.academicYear}`);
    return `${courseCode} cannot be taken in ${term.season} ${term.academicYear}. ${available.length ? `Available terms: ${available.join(", ")}.` : "No published offering is available in this planning window."}`;
  }
  if (term && (!course.creditHours || !Number.isFinite(course.creditHours))) return "Credit hours are unavailable for this course.";
  const used = context.courses.filter(item => item.code !== courseCode && assignments[item.code] === termId)
    .reduce((sum, item) => sum + (item.creditHours ?? 0), 0);
  if (term && used + (course.creditHours ?? 0) > term.creditLimit) return "Max credit hours reached";
  const next = { ...assignments, [courseCode]: termId };
  for (const dependent of context.courses.filter(item => item.code === courseCode || item.prerequisites.includes(courseCode))) {
    const destination = context.terms.find(item => item.id === next[dependent.code]);
    if (!destination) continue;
    for (const prerequisite of dependent.prerequisites) {
      if (context.passedCourseCodes.includes(prerequisite)) continue;
      const before = context.terms.find(item => item.id === next[prerequisite]);
      if (!before) return context.courses.some(item => item.code === prerequisite)
        ? `Choose a term for ${prerequisite} first. ${dependent.code} requires it as a prerequisite.`
        : `${dependent.code} requires ${prerequisite} to be completed first.`;
      if (before.termEnd >= destination.termStart) return `Cannot take ${dependent.code} in ${destination.season} ${destination.academicYear} before finishing ${prerequisite} in ${before.season} ${before.academicYear}.`;
    }
  }
  return null;
}
