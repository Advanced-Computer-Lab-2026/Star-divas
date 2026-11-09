import assert from "node:assert/strict";
import test from "node:test";
import {
  AdvisingDeadlineReminderService,
  buildAdvisorReminder,
  buildCoordinatorReminder,
  daysUntil,
  reminderStage,
} from "@/services/advisingDeadlineReminder.service";
import type {
  AdvisingReminderRepository,
  ReminderMailer,
  ReminderNotifier,
  ReminderRecord,
  ReminderStaff,
  ReminderStudent,
  ReminderTerm,
} from "@/types/advisingReminder.types";

const term: ReminderTerm = { id: "6ae4beb7e943ef3b1b133976", academicYear: "2026/2027", season: "Winter", advisingDeadline: "2026-11-12" };
const advisorA: ReminderStaff = { id: "a00000000000000000000001", fullName: "Mona Said", email: "mona.said@guc.edu.eg", role: "advisor" };
const advisorB: ReminderStaff = { id: "a00000000000000000000002", fullName: "Karim Adel", email: "karim.adel@guc.edu.eg", role: "advisor" };
const coordinator: ReminderStaff = { id: "c00000000000000000000001", fullName: "Noha Adel", email: "noha.adel@guc.edu.eg", role: "coordinator" };
const students: ReminderStudent[] = [
  { studentId: "64-10001", fullName: "Sara Ali", assignedAdvisorId: advisorA.id, scheduleStatus: "draft" },
  { studentId: "64-10002", fullName: "Omar Hany", assignedAdvisorId: advisorA.id, scheduleStatus: "processed" },
  { studentId: "64-10003", fullName: "Laila Samir", assignedAdvisorId: advisorA.id, scheduleStatus: "notStarted" },
  { studentId: "64-10004", fullName: "Youssef Nabil", assignedAdvisorId: advisorB.id, scheduleStatus: "readyForStudentReview" },
  // Removed or inactive advisor: not returned by findActiveAdvisors.
  { studentId: "64-10005", fullName: "Hana Fathy", assignedAdvisorId: "a00000000000000000000099", scheduleStatus: "reopened" },
  { studentId: "64-10006", fullName: "Ali Tarek", assignedAdvisorId: null, scheduleStatus: "draft" },
];

class FakeRepository implements AdvisingReminderRepository {
  terms = [term];
  reminders = new Map<string, ReminderRecord>();
  emails: Array<{ key: string; status: string }> = [];
  key(recipientId: string, termId: string, deadline: string, stage: number) { return `${recipientId}|${termId}|${deadline}|${stage}`; }
  async findTermsWithDeadlineBetween(from: string, to: string) {
    return this.terms.filter((item) => item.advisingDeadline >= from && item.advisingDeadline <= to);
  }
  async findAdvisingStudents() { return students; }
  async findActiveAdvisors(ids: string[]) { return [advisorA, advisorB].filter((advisor) => ids.includes(advisor.id)); }
  async findActiveCoordinators() { return [coordinator]; }
  async findReminder(recipientId: string, termId: string, deadline: string, stage: number) {
    return this.reminders.get(this.key(recipientId, termId, deadline, stage)) ?? null;
  }
  async ensureReminder(input: { recipientId: string; termId: string; deadline: string; stage: 7 | 3 | 1; emailStatus: ReminderRecord["emailStatus"] }) {
    const key = this.key(input.recipientId, input.termId, input.deadline, input.stage);
    if (!this.reminders.has(key)) this.reminders.set(key, { emailStatus: input.emailStatus, emailAttempts: 0 });
    return this.reminders.get(key)!;
  }
  async recordEmail(recipientId: string, termId: string, deadline: string, stage: 7 | 3 | 1, result: { status: "sent" | "failed" }) {
    const key = this.key(recipientId, termId, deadline, stage);
    const row = this.reminders.get(key)!;
    this.reminders.set(key, { emailStatus: result.status, emailAttempts: row.emailAttempts + 1 });
    this.emails.push({ key, status: result.status });
  }
}

class FakeNotifier implements ReminderNotifier {
  published: Array<Parameters<ReminderNotifier["publish"]>[0]> = [];
  async publish(input: Parameters<ReminderNotifier["publish"]>[0]) {
    this.published.push(input);
    return { id: `n${this.published.length}`.padEnd(24, "0") };
  }
}

class FakeMailer implements ReminderMailer {
  constructor(public on = false, public fail = false) {}
  sent: string[] = [];
  enabled() { return this.on; }
  async send(input: { to: string }) {
    if (this.fail) throw new Error("SMTP down");
    this.sent.push(input.to);
    return `<${input.to}>`;
  }
}

/** 9 Nov 2026 10:00 UTC is noon in Cairo; the deadline on the 12th is 3 days away. */
const at = (iso: string) => () => new Date(iso);

test("reminder stages: 7, 3 and 1 day(s) before, including the deadline day", () => {
  assert.deepEqual([8, 7, 5, 4, 3, 2, 1, 0, -1].map(reminderStage), [null, 7, 7, 7, 3, 3, 1, 1, null]);
  assert.equal(daysUntil("2026-11-09", "2026-11-12"), 3);
  assert.equal(daysUntil("2026-10-31", "2026-11-01"), 1);
});

test("advisors are reminded only about their own open schedules; coordinators get a summary", async () => {
  const repository = new FakeRepository();
  const notifier = new FakeNotifier();
  const summary = await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-09T10:00:00Z")).run();
  assert.deepEqual(summary, { termsChecked: 1, remindersPublished: 3, emailsSent: 0, emailsFailed: 0 });

  const forA = notifier.published.find((item) => item.recipientId === advisorA.id)!;
  assert.equal(forA.title, "Advising deadline in 3 days");
  assert.equal(forA.eventKey, `advising-deadline-reminder:${term.id}:2026-11-12:3d`);
  assert.equal(forA.actionUrl, "/advisor/students");
  assert.match(forA.message, /^2 of your assigned advising schedules are still open for Winter 2026\/2027\./);
  assert.match(forA.message, /64-10001 Sara Ali \(Draft\); 64-10003 Laila Samir \(Not started\)\./);
  assert.doesNotMatch(forA.message, /64-10002/, "processed schedules are not open");

  const forB = notifier.published.find((item) => item.recipientId === advisorB.id)!;
  assert.match(forB.message, /^1 of your assigned advising schedules is still open/);
  assert.match(forB.message, /Ready for student review/);

  const forCoordinator = notifier.published.find((item) => item.recipientId === coordinator.id)!;
  assert.equal(forCoordinator.actionUrl, "/coordinator/workflow");
  assert.match(forCoordinator.message, /^5 advising schedules are still open for Winter 2026\/2027: 1 not started, 2 draft, 1 ready for student review, 1 reopened\./);
  assert.match(forCoordinator.message, /By advisor: Mona Said \(2\); Karim Adel \(1\)\./);
  assert.match(forCoordinator.message, /2 open schedules have no active assigned advisor\./);
});

test("each stage is sent once; the next stage is sent when it becomes due", async () => {
  const repository = new FakeRepository();
  const notifier = new FakeNotifier();
  await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-09T10:00:00Z")).run();
  const again = await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-10T10:00:00Z")).run();
  assert.equal(again.remindersPublished, 0, "2 days left is still the 3-day stage");
  const lastDay = await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-12T20:00:00Z")).run();
  assert.equal(lastDay.remindersPublished, 3);
  assert.equal(notifier.published.at(-1)?.title, "Advising deadline is today");
  const afterDeadline = await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-13T09:00:00Z")).run();
  assert.equal(afterDeadline.termsChecked, 0);
});

test("no reminders when nothing is open or the deadline is far away", async () => {
  const notifier = new FakeNotifier();
  const far = await new AdvisingDeadlineReminderService(new FakeRepository(), notifier, new FakeMailer(), at("2026-10-01T10:00:00Z")).run();
  assert.equal(far.termsChecked, 0);
  const repository = new FakeRepository();
  repository.findAdvisingStudents = async () => students.map((student) => ({ ...student, scheduleStatus: "processed" }));
  const done = await new AdvisingDeadlineReminderService(repository, notifier, new FakeMailer(), at("2026-11-09T10:00:00Z")).run();
  assert.equal(done.remindersPublished, 0);
  assert.equal(notifier.published.length, 0);
});

test("emails are sent once when enabled, retried after failure, and never when disabled", async () => {
  const repository = new FakeRepository();
  const mailer = new FakeMailer(true, true);
  const service = () => new AdvisingDeadlineReminderService(repository, new FakeNotifier(), mailer, at("2026-11-09T10:00:00Z"));
  const failed = await service().run();
  assert.equal(failed.emailsFailed, 3);
  mailer.fail = false;
  const retried = await service().run();
  assert.equal(retried.emailsSent, 3);
  assert.deepEqual(mailer.sent.sort(), [advisorA.email, advisorB.email, coordinator.email].sort());
  const quiet = await service().run();
  assert.equal(quiet.emailsSent, 0, "a sent email is never repeated");

  const disabled = new FakeMailer(false);
  await new AdvisingDeadlineReminderService(new FakeRepository(), new FakeNotifier(), disabled, at("2026-11-09T10:00:00Z")).run();
  assert.deepEqual(disabled.sent, []);
});

test("long lists are shortened to stay inside the notification size limit", () => {
  const many = Array.from({ length: 40 }, (_, index) => ({
    studentId: `64-1${String(index).padStart(4, "0")}`, fullName: `Student ${index}`, assignedAdvisorId: advisorA.id, scheduleStatus: "draft",
  }));
  const reminder = buildAdvisorReminder(term, 1, many);
  assert.equal(reminder.title, "Advising deadline is tomorrow");
  assert.match(reminder.message, /; and 25 more\.$/);
  assert.ok(reminder.message.length < 4000);
  assert.ok(buildCoordinatorReminder(term, 1, many, [advisorA]).message.length < 4000);
});
