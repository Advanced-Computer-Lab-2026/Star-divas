import type { StandingRecordSeason } from "@/constants";
import type { ProbationWarningEmailJob } from "@/types/academicStanding.types";

/** Winter 2026/2027 -> 4052, Spring 2026/2027 -> 4053, so Spring 2025/2026 (4051) is just before Winter 2026/2027. */
export function semesterIndex(academicYear: string, season: StandingRecordSeason): number {
  const start = Number(academicYear.slice(0, 4));
  if (!/^\d{4}\/\d{4}$/.test(academicYear) || Number(academicYear.slice(5)) !== start + 1) {
    throw new Error(`Invalid academic year: ${academicYear}`);
  }
  return start * 2 + (season === "Spring" ? 1 : 0);
}

export function termLabel(term: { academicYear: string; season: string }): string {
  return `${term.season} ${term.academicYear}`;
}

/**
 * Given every recorded semester, returns the later semester of each consecutive probation pair.
 * Only the first such pair in a run triggers a warning, so a third probation semester does not repeat it.
 */
export function probationWarningTargets<T extends { semesterIndex: number; standing: string }>(records: T[]): { target: T; previous: T }[] {
  const sorted = [...records].sort((a, b) => a.semesterIndex - b.semesterIndex);
  const result: { target: T; previous: T }[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1], target = sorted[i];
    if (target.semesterIndex - previous.semesterIndex !== 1) continue;
    if (previous.standing !== "probation" || target.standing !== "probation") continue;
    const earlier = sorted[i - 2];
    const continuesRun = earlier && previous.semesterIndex - earlier.semesterIndex === 1 && earlier.standing === "probation";
    if (!continuesRun) result.push({ target, previous });
  }
  return result;
}

export function probationWarningEmail(job: ProbationWarningEmailJob): { to: string; subject: string; text: string } {
  const advisor = job.advisor
    ? `Please contact your academic advisor, ${job.advisor.fullName} (${job.advisor.email}), as soon as possible to plan your next semester.`
    : "Please contact the advising office as soon as possible to plan your next semester.";
  return {
    to: job.studentEmail,
    subject: "GUC advising system: academic probation warning",
    text: `Dear ${job.studentName},\n\n`
      + `Our records show that you have remained on academic probation for two consecutive semesters (${job.previousTermLabel} and ${job.termLabel}).\n\n`
      + "If you do not leave probation in the following semester, you may be exposed to termination from the university.\n\n"
      + `${advisor}\n\nGUC Advising`,
  };
}
