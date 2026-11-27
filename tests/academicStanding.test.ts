import assert from "node:assert/strict";
import test from "node:test";
import { createAcademicStandingHandlers } from "@/lib/academicStandingApi";
import {
  AcademicStandingService, StandingAccessError, StandingNotFoundError, StandingValidationError, type WarningMailer,
} from "@/services/academicStanding.service";
import type {
  AcademicStandingRepositoryPort, ProbationWarningEmailJob, StandingActor, StandingRecordDTO,
  StandingStudent, StandingTermRef, WarningEmailResult,
} from "@/types/academicStanding.types";
import { probationWarningEmail, probationWarningTargets, semesterIndex } from "@/utils/academicStanding.utils";
import { recordStandingSchema } from "@/validators/academicStanding.validator";

const coordinator: StandingActor = { userId: "000000000000000000000001", fullName: "Noha Adel", role: "coordinator", accountStatus: "active" };
const advisor: StandingActor = { userId: "000000000000000000000002", fullName: "Ali Advisor", role: "advisor", accountStatus: "active", inAdvisingSystem: true };
const student: StandingStudent = {
  userId: "000000000000000000000010", studentId: "64-10001", fullName: "Mariam Advising",
  email: "mariam@student.guc.edu.eg", role: "advisingStudent", accountStatus: "active",
  advisor: { fullName: "Ali Advisor", email: "ali@guc.edu.eg" },
};
const terms: StandingTermRef[] = [
  { id: "a00000000000000000000001", academicYear: "2025/2026", season: "Winter" },
  { id: "a00000000000000000000002", academicYear: "2025/2026", season: "Spring" },
  { id: "a00000000000000000000003", academicYear: "2026/2027", season: "Winter" },
];

/** In-memory repository mirroring the real one's warning rules. */
class FakeRepository implements AcademicStandingRepositoryPort {
  records = new Map<string, { term: StandingTermRef; standing: "good" | "probation"; warning: null | { previous: string; emailStatus: string } }>();
  notices: string[] = [];
  students = new Map([[student.studentId, student]]);
  async findStudent(id: string) { return this.students.get(id) ?? null; }
  async findTerm(id: string) { return terms.find((term) => term.id === id) ?? null; }
  async listTerms() { return terms; }
  async listRecords(): Promise<StandingRecordDTO[]> {
    return [...this.records.values()].map(({ term, standing, warning }) => ({
      id: term.id, termId: term.id, termLabel: `${term.season} ${term.academicYear}`, standing,
      recordedByName: coordinator.fullName, recordedAt: "2026-11-27T10:00:00.000Z",
      warning: warning && { previousTermLabel: warning.previous, notifiedAt: "2026-11-27T10:00:00.000Z", emailStatus: warning.emailStatus as never, emailSentAt: null },
    }));
  }
  async saveStanding({ term, standing }: { term: StandingTermRef; standing: "good" | "probation" }) {
    const existing = this.records.get(term.id);
    this.records.set(term.id, { term, standing, warning: existing?.warning ?? null });
    const rows = [...this.records.values()].map((row) => ({ ...row, semesterIndex: semesterIndex(row.term.academicYear, row.term.season) }));
    for (const { target, previous } of probationWarningTargets(rows)) {
      const stored = this.records.get(target.term.id)!;
      if (stored.warning) continue;
      stored.warning = { previous: `${previous.term.season} ${previous.term.academicYear}`, emailStatus: "pending" };
      this.notices.push(target.term.id);
    }
  }
  async pendingWarningIds() {
    return [...this.records.values()].filter((row) => row.warning && ["pending", "failed", "notConfigured"].includes(row.warning.emailStatus)).map((row) => row.term.id);
  }
  async claimWarningEmail(id: string): Promise<ProbationWarningEmailJob | null> {
    const row = this.records.get(id)!;
    if (!row.warning || !["pending", "failed", "notConfigured"].includes(row.warning.emailStatus)) return null;
    row.warning.emailStatus = "sending";
    return { recordId: id, studentEmail: student.email, studentName: student.fullName, previousTermLabel: row.warning.previous, termLabel: `${row.term.season} ${row.term.academicYear}`, advisor: student.advisor };
  }
  async finishWarningEmail(id: string, result: WarningEmailResult) { this.records.get(id)!.warning!.emailStatus = result.status; }
}

function mailer(overrides: Partial<WarningMailer> = {}) {
  const sent: { to: string; subject: string; text: string }[] = [];
  return { sent, mailer: { configured: () => true, send: async (input: { to: string; subject: string; text: string }) => { sent.push(input); return "msg-1"; }, ...overrides } };
}

test("semester index makes Spring then the next Winter consecutive", () => {
  assert.equal(semesterIndex("2026/2027", "Winter") - semesterIndex("2025/2026", "Spring"), 1);
  assert.equal(semesterIndex("2025/2026", "Spring") - semesterIndex("2025/2026", "Winter"), 1);
  assert.throws(() => semesterIndex("2025/2027", "Winter"));
});

test("only the first consecutive probation pair in a run is a warning target", () => {
  const rows = [
    { semesterIndex: 4050, standing: "probation" }, { semesterIndex: 4051, standing: "probation" },
    { semesterIndex: 4052, standing: "probation" }, { semesterIndex: 4053, standing: "good" },
    { semesterIndex: 4054, standing: "probation" }, { semesterIndex: 4056, standing: "probation" },
  ];
  assert.deepEqual(probationWarningTargets(rows).map(({ target }) => target.semesterIndex), [4051]);
});

test("the warning email names both semesters, the termination risk and the advisor", () => {
  const email = probationWarningEmail({ recordId: "x", studentEmail: student.email, studentName: student.fullName, previousTermLabel: "Winter 2025/2026", termLabel: "Spring 2025/2026", advisor: student.advisor });
  assert.equal(email.to, student.email);
  assert.match(email.text, /two consecutive semesters \(Winter 2025\/2026 and Spring 2025\/2026\)/);
  assert.match(email.text, /exposed to termination from the university/);
  assert.match(email.text, /ali@guc\.edu\.eg/);
});

test("second consecutive probation semester sends one email and one notice, never twice", async () => {
  const repository = new FakeRepository();
  const { sent, mailer: m } = mailer();
  const service = new AcademicStandingService(repository, m);
  await service.record(coordinator, student.studentId, { termId: terms[0].id, standing: "probation" });
  assert.equal(sent.length, 0);
  const result = await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "probation" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, student.email);
  assert.deepEqual(repository.notices, [terms[1].id]);
  assert.equal(result.records.find((record) => record.termId === terms[1].id)?.warning?.emailStatus, "sent");
  await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "probation" });
  await service.record(coordinator, student.studentId, { termId: terms[2].id, standing: "probation" });
  assert.equal(sent.length, 1, "re-saving or a third probation semester must not repeat the warning");
  assert.equal(repository.notices.length, 1);
});

test("probation separated by good standing does not warn", async () => {
  const repository = new FakeRepository();
  const { sent, mailer: m } = mailer();
  const service = new AcademicStandingService(repository, m);
  await service.record(coordinator, student.studentId, { termId: terms[0].id, standing: "probation" });
  await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "good" });
  await service.record(coordinator, student.studentId, { termId: terms[2].id, standing: "probation" });
  assert.equal(sent.length, 0);
});

test("a failed email keeps the standing saved and is sent on retry", async () => {
  const repository = new FakeRepository();
  let fail = true;
  const sent: string[] = [];
  const service = new AcademicStandingService(repository, {
    configured: () => true,
    send: async (input) => { if (fail) throw new Error("smtp down"); sent.push(input.to); return "msg-2"; },
  });
  const originalError = console.error; console.error = () => {};
  try {
    await service.record(coordinator, student.studentId, { termId: terms[0].id, standing: "probation" });
    const failed = await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "probation" });
    assert.equal(failed.records.find((record) => record.termId === terms[1].id)?.warning?.emailStatus, "failed");
  } finally { console.error = originalError; }
  fail = false;
  const retried = await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "probation" });
  assert.deepEqual(sent, [student.email]);
  assert.equal(retried.records.find((record) => record.termId === terms[1].id)?.warning?.emailStatus, "sent");
});

test("missing SMTP settings are recorded instead of pretending the email was sent", async () => {
  const repository = new FakeRepository();
  const service = new AcademicStandingService(repository, { configured: () => false, send: async () => { throw new Error("must not send"); } });
  await service.record(coordinator, student.studentId, { termId: terms[0].id, standing: "probation" });
  const result = await service.record(coordinator, student.studentId, { termId: terms[1].id, standing: "probation" });
  assert.equal(result.records.find((record) => record.termId === terms[1].id)?.warning?.emailStatus, "notConfigured");
});

test("only Coordinators record; Advisors read; removed advisors, students and non-advising students are refused", async () => {
  const repository = new FakeRepository();
  const service = new AcademicStandingService(repository, mailer().mailer);
  await assert.rejects(service.record(advisor, student.studentId, { termId: terms[0].id, standing: "good" }), StandingAccessError);
  assert.equal((await service.overview(advisor, student.studentId)).canRecord, false);
  assert.equal((await service.overview(coordinator, student.studentId)).canRecord, true);
  await assert.rejects(service.overview({ ...advisor, inAdvisingSystem: false }, student.studentId), StandingAccessError);
  await assert.rejects(service.overview({ ...coordinator, role: "advisingStudent" }, student.studentId), StandingAccessError);
  repository.students.set("64-20000", { ...student, studentId: "64-20000", role: "normalStudent" });
  await assert.rejects(service.overview(coordinator, "64-20000"), StandingNotFoundError);
  await assert.rejects(service.record(coordinator, student.studentId, { termId: "b00000000000000000000009", standing: "good" }), StandingValidationError);
});

test("the request body only accepts a term ID and a known standing", () => {
  assert.equal(recordStandingSchema.safeParse({ termId: terms[0].id, standing: "probation" }).success, true);
  assert.equal(recordStandingSchema.safeParse({ termId: terms[0].id, standing: "expelled" }).success, false);
  assert.equal(recordStandingSchema.safeParse({ termId: terms[0].id, standing: "good", extra: 1 }).success, false);
});

test("HTTP: signed-out reads get 401 and cross-site writes get 403", async () => {
  const service = new AcademicStandingService(new FakeRepository(), mailer().mailer);
  const handlers = createAcademicStandingHandlers(async () => null, service);
  const context = { params: Promise.resolve({ studentId: student.studentId }) };
  const read = await handlers.GET(new Request("http://localhost/api/advising-students/64-10001/academic-standing"), context);
  assert.equal(read.status, 401);
  const signedIn = createAcademicStandingHandlers(async () => coordinator, service);
  const write = await signedIn.POST(new Request("http://localhost/api/advising-students/64-10001/academic-standing", {
    method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" },
    body: JSON.stringify({ termId: terms[0].id, standing: "good" }),
  }), context);
  assert.equal(write.status, 403);
});
