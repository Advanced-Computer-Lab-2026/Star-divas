/**
 * File overview: Requirement 121 rules. Before the advising deadline, each
 * Advisor is reminded about their assigned advising schedules that remain open
 * (not processed), and each Coordinator receives a summary of every open one.
 */
import {
  ADVISING_REMINDER_MAX_EMAIL_ATTEMPTS,
  ADVISING_REMINDER_STAGE_DAYS,
  OPEN_SCHEDULE_LABELS,
  type AdvisingReminderStage,
} from "@/constants/advisingReminders";
import type {
  AdvisingReminderRepository,
  AdvisingReminderRunSummary,
  ReminderMailer,
  ReminderNotifier,
  ReminderStaff,
  ReminderStudent,
  ReminderTerm,
} from "@/types/advisingReminder.types";
import { formatCairoDate } from "@/utils/format.utils";
import { cairoDateString } from "@/utils/termDates";

const LISTED_STUDENTS = 15;
const LISTED_ADVISORS = 8;

function addDays(dateOnly: string, days: number): string {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysUntil(today: string, deadline: string): number {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** The most urgent stage that applies: 4–7 days → 7, 2–3 → 3, 0–1 → 1; otherwise none. */
export function reminderStage(daysLeft: number): AdvisingReminderStage | null {
  if (daysLeft < 0) return null;
  return [...ADVISING_REMINDER_STAGE_DAYS].sort((a, b) => a - b).find((stage) => daysLeft <= stage) ?? null;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function reminderTitle(daysLeft: number): string {
  if (daysLeft === 0) return "Advising deadline is today";
  if (daysLeft === 1) return "Advising deadline is tomorrow";
  return `Advising deadline in ${daysLeft} days`;
}

function deadlineSentence(term: ReminderTerm): string {
  return `The advising deadline is ${formatCairoDate(term.advisingDeadline)} (end of day, Cairo time).`;
}

function termLabel(term: ReminderTerm): string {
  return `${term.season} ${term.academicYear}`;
}

function statusLabel(status: string): string {
  return OPEN_SCHEDULE_LABELS[status] ?? status;
}

export function buildAdvisorReminder(term: ReminderTerm, daysLeft: number, students: ReminderStudent[]) {
  const listed = students.slice(0, LISTED_STUDENTS)
    .map((student) => `${student.studentId} ${student.fullName} (${statusLabel(student.scheduleStatus)})`);
  const more = students.length - listed.length;
  return {
    title: reminderTitle(daysLeft),
    message: [
      `${plural(students.length, "of your assigned advising schedules is", "of your assigned advising schedules are")} still open for ${termLabel(term)}. ${deadlineSentence(term)}`,
      `Still open: ${listed.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`,
    ].join("\n"),
    actionUrl: "/advisor/students",
  };
}

export function buildCoordinatorReminder(
  term: ReminderTerm,
  daysLeft: number,
  students: ReminderStudent[],
  advisors: ReminderStaff[],
) {
  const byStatus = new Map<string, number>();
  for (const student of students) byStatus.set(student.scheduleStatus, (byStatus.get(student.scheduleStatus) ?? 0) + 1);
  const statusParts = Object.keys(OPEN_SCHEDULE_LABELS)
    .filter((status) => byStatus.get(status))
    .map((status) => `${byStatus.get(status)} ${statusLabel(status).toLowerCase()}`);

  const advisorNames = new Map(advisors.map((advisor) => [advisor.id, advisor.fullName]));
  const perAdvisor = new Map<string, number>();
  let withoutAdvisor = 0;
  for (const student of students) {
    const name = student.assignedAdvisorId ? advisorNames.get(student.assignedAdvisorId) : undefined;
    if (name) perAdvisor.set(name, (perAdvisor.get(name) ?? 0) + 1);
    else withoutAdvisor += 1;
  }
  const advisorParts = [...perAdvisor.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, LISTED_ADVISORS)
    .map(([name, count]) => `${name} (${count})`);

  const lines = [
    `${plural(students.length, "advising schedule is", "advising schedules are")} still open for ${termLabel(term)}${statusParts.length ? `: ${statusParts.join(", ")}` : ""}. ${deadlineSentence(term)}`,
  ];
  if (advisorParts.length) lines.push(`By advisor: ${advisorParts.join("; ")}${perAdvisor.size > advisorParts.length ? "; and more" : ""}.`);
  if (withoutAdvisor) lines.push(`${plural(withoutAdvisor, "open schedule has", "open schedules have")} no active assigned advisor.`);
  return { title: reminderTitle(daysLeft), message: lines.join("\n"), actionUrl: "/coordinator/workflow" };
}

export class AdvisingDeadlineReminderService {
  constructor(
    private readonly repository: AdvisingReminderRepository,
    private readonly notifier: ReminderNotifier,
    private readonly mailer: ReminderMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(): Promise<AdvisingReminderRunSummary> {
    const today = cairoDateString(this.now());
    const furthestStage = Math.max(...ADVISING_REMINDER_STAGE_DAYS);
    const terms = await this.repository.findTermsWithDeadlineBetween(today, addDays(today, furthestStage));
    const summary: AdvisingReminderRunSummary = { termsChecked: 0, remindersPublished: 0, emailsSent: 0, emailsFailed: 0 };

    for (const term of terms) {
      const daysLeft = daysUntil(today, term.advisingDeadline);
      const stage = reminderStage(daysLeft);
      if (stage === null) continue;
      summary.termsChecked += 1;

      const open = (await this.repository.findAdvisingStudents(term.id))
        .filter((student) => student.scheduleStatus !== "processed");
      if (!open.length) continue;

      const byAdvisor = new Map<string, ReminderStudent[]>();
      for (const student of open) {
        if (!student.assignedAdvisorId) continue;
        byAdvisor.set(student.assignedAdvisorId, [...(byAdvisor.get(student.assignedAdvisorId) ?? []), student]);
      }
      const advisors = await this.repository.findActiveAdvisors([...byAdvisor.keys()]);
      for (const advisor of advisors) {
        const assigned = byAdvisor.get(advisor.id) ?? [];
        await this.deliver(term, stage, advisor, assigned.length, buildAdvisorReminder(term, daysLeft, assigned), summary);
      }
      const coordinatorReminder = buildCoordinatorReminder(term, daysLeft, open, advisors);
      for (const coordinator of await this.repository.findActiveCoordinators()) {
        await this.deliver(term, stage, coordinator, open.length, coordinatorReminder, summary);
      }
    }
    return summary;
  }

  /** Publishes one reminder per recipient and stage, then emails it once if emails are enabled. */
  private async deliver(
    term: ReminderTerm,
    stage: AdvisingReminderStage,
    recipient: ReminderStaff,
    openCount: number,
    reminder: { title: string; message: string; actionUrl: string },
    summary: AdvisingReminderRunSummary,
  ) {
    try {
      let record = await this.repository.findReminder(recipient.id, term.id, term.advisingDeadline, stage);
      if (!record) {
        const notification = await this.notifier.publish({
          recipientId: recipient.id,
          eventKey: `advising-deadline-reminder:${term.id}:${term.advisingDeadline}:${stage}d`,
          title: reminder.title,
          message: reminder.message,
          category: "schedule",
          actionUrl: reminder.actionUrl,
          relatedEntity: { entityType: "term", entityId: term.id },
        });
        record = await this.repository.ensureReminder({
          recipientId: recipient.id, recipientRole: recipient.role, termId: term.id, deadline: term.advisingDeadline,
          stage, openCount, notificationId: notification.id, emailStatus: this.mailer.enabled() ? "pending" : "disabled",
        });
        summary.remindersPublished += 1;
      }

      const retryEmail = record.emailStatus === "pending"
        || (record.emailStatus === "failed" && record.emailAttempts < ADVISING_REMINDER_MAX_EMAIL_ATTEMPTS);
      if (!retryEmail || !this.mailer.enabled()) return;
      try {
        const messageId = await this.mailer.send({
          to: recipient.email,
          subject: `${reminder.title} - ${termLabel(term)}`,
          text: `Hello ${recipient.fullName},\n\n${reminder.message}\n\nOpen GUC Advising to review them.\n`,
        });
        await this.repository.recordEmail(recipient.id, term.id, term.advisingDeadline, stage, { status: "sent", messageId });
        summary.emailsSent += 1;
      } catch (error) {
        await this.repository.recordEmail(recipient.id, term.id, term.advisingDeadline, stage, {
          status: "failed", error: error instanceof Error ? error.message : "Email delivery failed",
        });
        summary.emailsFailed += 1;
      }
    } catch (error) {
      // One recipient's failure must not stop the others; the next check retries.
      console.error(`Advising deadline reminder failed for ${recipient.role} ${recipient.id}:`, error);
    }
  }
}
