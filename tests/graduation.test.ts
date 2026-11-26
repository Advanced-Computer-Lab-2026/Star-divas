import assert from "node:assert/strict";
import test from "node:test";
import { GraduationError, GraduationService } from "@/services/graduation.service";
import { createGraduationHandlers } from "@/lib/graduationApi";
import type { ExitExamRequest, GraduationActor, GraduationInput, GraduationPerson, GraduationPlan, GraduationQuery, GraduationRepository, GraduationScope, GraduationSnapshot, GraduationStore } from "@/types/graduation.types";
import { graduationContext, graduationIssues, graduationSelectionIssue, graduationWindow, standardGraduationHours } from "@/utils/graduation.utils";
import { graduationCreateSchema, graduationDecisionSchema, graduationQuerySchema, exitExamCreateSchema } from "@/validators/graduation.validator";
import { navigationForRole } from "@/utils/navigation.utils";

const id = (n: number) => n.toString(16).padStart(24, "0");
const now = new Date("2026-11-10T12:00:00Z");
const advisor: GraduationPerson = { userId: id(1), role: "advisor", accountStatus: "active", inAdvisingSystem: true, fullName: "Mazen Advisor", email: "mazen@guc.edu.eg" };
const otherAdvisor: GraduationPerson = { ...advisor, userId: id(2), fullName: "Other Advisor" };
const coordinator: GraduationPerson = { ...advisor, userId: id(3), role: "coordinator" };
const student: GraduationPerson = { ...advisor, userId: id(4), role: "advisingStudent", studentId: "64-12345" };
const otherStudent: GraduationPerson = { ...student, userId: id(5), studentId: "64-99999" };
const admin: GraduationPerson = { ...advisor, userId: id(6), role: "administrator" };
function fixture(): GraduationSnapshot {
  return {
    student: { studentId: "64-12345", fullName: "Graduating Student", currentSemester: 7, gpa: 2.1,
      academicRecord: { completedHours: 150, completed: [{ code: "PRE", grade: "A", academicYear: "2025/2026", season: "Winter" }], current: [], remaining: ["A", "B", "C"], failed: ["C"], unattended: [] } },
    terms: [
      { id: id(11), academicYear: "2026/2027", season: "Winter", termStart: "2026-10-01", termEnd: "2027-01-31", advisingDeadline: "2026-11-15" },
      { id: id(12), academicYear: "2026/2027", season: "Spring", termStart: "2027-02-01", termEnd: "2027-05-31", advisingDeadline: "2027-02-01" },
      { id: id(13), academicYear: "2026/2027", season: "Summer", termStart: "2027-06-01", termEnd: "2027-09-30", advisingDeadline: "2027-06-01" },
    ],
    courses: [
      { _id: id(21), code: "A", title: "First course", creditHours: 10, prerequisites: ["PRE"], offeringSeasons: ["Winter", "Spring"] },
      { _id: id(22), code: "B", title: "Following course", creditHours: 12, prerequisites: ["A"], offeringSeasons: ["Winter", "Spring"] },
      { _id: id(23), code: "C", title: "Failed course", creditHours: 6, prerequisites: [], offeringSeasons: ["SummerRound2"] },
    ],
    published: [{ term: id(11), courseCode: "A" }, { term: id(11), courseCode: "B" }, { term: id(12), courseCode: "A" }, { term: id(12), courseCode: "B" }, { term: id(13), courseCode: "C" }], approvals: [], exits: [],
  };
}
function validInput(): GraduationInput {
  return { studentId: student.studentId!, terms: [{ term: id(11), courses: ["A"] }, { term: id(12), courses: ["B"] }, { term: id(13), courses: ["C"] }], exitExamRequestId: null };
}
class MemoryStore implements GraduationRepository {
  async planningTerms() { return structuredClone(this.data.terms); }
  async exitCandidates(query: Pick<GraduationQuery, "page" | "search">, termId: string) {
    const student = this.data.student;
    const failed = [...new Set(student?.academicRecord.failed ?? [])];
    const eligible = student && failed.length === 1 && this.data.courses.some(course => course.code === failed[0]) &&
      !this.exitsData.some(request => request.studentId === student.studentId && request.courseCode === failed[0] && request.term === termId && ["pending", "approved"].includes(request.status)) &&
      (!query.search || student.studentId.includes(query.search));
    return { entries: eligible ? [{ studentId: student.studentId, fullName: student.fullName, email: this.people.find(person => person.studentId === student.studentId)?.email ?? "", courseCode: failed[0] }] : [], total: eligible ? 1 : 0 };
  }
  data = fixture(); plansData: GraduationPlan[] = []; exitsData: ExitExamRequest[] = [];
  people = structuredClone([advisor, otherAdvisor, coordinator, student, otherStudent, admin]);
  async transaction<T>(work: (store: GraduationStore) => Promise<T>) { return work(this); }
  async account(userId: string) { return this.people.find(person => person.userId === userId) ?? null; }
  async snapshot(studentId: string) { return { ...structuredClone(this.data), student: this.data.student?.studentId === studentId ? structuredClone(this.data.student) : null, exits: structuredClone(this.exitsData) }; }
  async plan(planId: string) { return structuredClone(this.plansData.find(plan => plan.id === planId) ?? null); }
  async planForStudent(studentId: string) { return structuredClone(this.plansData.find(plan => plan.studentId === studentId) ?? null); }
  async exit(exitId: string) { return structuredClone(this.exitsData.find(exit => exit.id === exitId) ?? null); }
  private visible<T extends { studentId: string; advisorId: string; status: string }>(rows: T[], scope: GraduationScope, query: GraduationQuery) {
    const entries = rows.filter(row => (!scope.advisorId || row.advisorId === scope.advisorId) && (!scope.studentId || row.studentId === scope.studentId) &&
      (!scope.submittedOnly || ["submitted", "accepted"].includes(row.status)) && (!scope.acceptedOnly || row.status === "accepted") && (!query.status || row.status === query.status));
    return { entries: structuredClone(entries), total: entries.length };
  }
  async plans(scope: GraduationScope, query: GraduationQuery) { return this.visible(this.plansData, scope, query); }
  async exits(scope: GraduationScope, query: GraduationQuery) { return this.visible(this.exitsData, scope, query); }
  async insertPlan(plan: Omit<GraduationPlan, "id">) { const row = { ...structuredClone(plan), id: id(100 + this.plansData.length) }; this.plansData.push(row); return structuredClone(row); }
  async updatePlan(plan: GraduationPlan, status: GraduationPlan["status"], version: number) {
    const index = this.plansData.findIndex(row => row.id === plan.id && row.status === status && row.version === version);
    if (index < 0) return null;
    this.plansData[index] = { ...structuredClone(plan), version: version + 1 };
    return structuredClone(this.plansData[index]);
  }
  async deletePlan(planId: string, advisorId: string, version: number) {
    const index = this.plansData.findIndex(row => row.id === planId && row.advisorId === advisorId && row.status === "privateDraft" && row.version === version);
    if (index < 0) return false; this.plansData.splice(index, 1); return true;
  }
  async insertExit(exit: Omit<ExitExamRequest, "id">) { const row = { ...structuredClone(exit), id: id(200 + this.exitsData.length) }; this.exitsData.push(row); return structuredClone(row); }
  async updateExit(exit: ExitExamRequest, version: number) {
    const index = this.exitsData.findIndex(row => row.id === exit.id && row.status === "pending" && row.version === version);
    if (index < 0) return null;
    this.exitsData[index] = { ...structuredClone(exit), version: version + 1 }; return structuredClone(this.exitsData[index]);
  }
}
const setup = () => { const store = new MemoryStore(); return { store, service: new GraduationService(store, () => now) }; };
const status = (code: number) => (error: unknown) => error instanceof GraduationError && error.status === code;

test("one plan per student: own draft can be found again and another Advisor cannot create a duplicate", async () => {
  const { service, store } = setup();
  const plan = await service.createPlan(advisor, validInput());
  assert.equal((await service.context(advisor, plan.studentId)).existingPlanId, plan.id);
  const hidden = await service.context(otherAdvisor, plan.studentId);
  assert.equal(hidden.existingPlanId, null);
  for (const actor of [advisor, otherAdvisor]) await assert.rejects(service.createPlan(actor, validInput()), status(409));
  assert.equal(store.plansData.length, 1);
  assert.equal((await service.listPlans(otherAdvisor, { page: 1 })).total, 0);
});
test("one plan per student: submitted/accepted plans remain unique and deleting a private draft frees its student", async () => {
  const { service } = setup();
  let plan = await service.createPlan(advisor, validInput());
  await service.deletePlan(advisor, plan.id, plan.version);
  plan = await service.createPlan(advisor, validInput());
  plan = await service.submitPlan(advisor, plan.id, plan.version);
  await assert.rejects(service.createPlan(advisor, validInput()), status(409));
  plan = await service.decidePlan(coordinator, plan.id, { version: plan.version, decision: "accepted", note: "Approved" });
  await assert.rejects(service.createPlan(advisor, validInput()), status(409));
});

test("103: computes semester limits, ceil probation reduction and no probation increase", () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 10].map(semester => standardGraduationHours(semester, false)), [34, 34, 30, 30, 28, 24, 24]);
  assert.equal(standardGraduationHours(5, true), 23);
  const data = fixture(); data.student!.gpa = 3.7; data.approvals.push({ term: id(11), requestedHours: 10, courses: ["A"] });
  assert.equal(graduationContext(data, now).terms[0].creditLimit, 21);
});
test("103: builds consecutive seasons, never skips a missing term or exceeds one year", () => {
  const data = fixture();
  assert.deepEqual(graduationWindow(data, now).terms.map(term => term.season), ["Winter", "Spring", "Summer"]);
  data.terms.splice(1, 1); assert.match(graduationWindow(data, now).issues.join(" "), /Configure Spring/);
  data.terms[1].termEnd = "2027-10-02"; assert.match(graduationWindow(data, now).issues.join(" "), /within one year/);
});
test("103: semester allowances advance across normal terms and remain stable in summer", () => {
  const data = fixture();
  data.terms.push({ ...data.terms[0], id: id(14), academicYear: "2027/2028", termStart: "2027-10-01", termEnd: "2028-01-31", advisingDeadline: "2027-10-01" });
  data.terms[0].advisingDeadline = "2026-11-01";
  assert.deepEqual(graduationContext(data, now).terms.map(term => term.standardCreditLimit), [28, 24, 24]);
  data.student!.currentSemester = 8;
  assert.deepEqual(graduationContext(data, new Date("2027-03-01T12:00:00Z"), id(11)).terms.map(term => term.standardCreditLimit), [28, 24, 24]);
});
test("103: approvals for a different term or unrelated courses cannot lift a term limit", async () => {
  const { service, store } = setup();
  store.data.courses[0].creditHours = 30;
  store.data.approvals = [{ term: id(12), requestedHours: 10, courses: ["A"] }];
  const plan = await service.createPlan(advisor, { ...validInput(), terms: [] });
  await assert.rejects(service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 }), status(422));
  store.data.approvals = [{ term: id(11), requestedHours: 10, courses: ["NOT-IN-PLAN"] }];
  const updated = await service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 });
  await assert.rejects(service.submitPlan(advisor, plan.id, updated.version), error => status(422)(error) && (error as GraduationError).issues.some(issue => /covering/.test(issue)));
});
test("graduation planning retains the current Winter after its advising deadline", () => {
  const data = fixture();
  const window = graduationWindow(data, new Date("2026-11-20T12:00:00Z"));
  assert.deepEqual(window.terms.map(term => `${term.season} ${term.academicYear}`), ["Winter 2026/2027", "Spring 2026/2027", "Summer 2026/2027"]);
  assert.deepEqual(window.issues, []);
  assert.equal(graduationWindow(data, new Date("2027-02-01T12:00:00Z")).terms[0].season, "Spring");
});

test("103: expired planning windows and missing credit hours cannot be finalized", async () => {
  const { service, store } = setup();
  const plan = await service.createPlan(advisor, validInput());
  const later = new GraduationService(store, () => new Date("2027-04-01T12:00:00Z"));
  await assert.rejects(later.submitPlan(advisor, plan.id, 1), error => status(422)(error) && (error as GraduationError).issues.some(issue => /expired/.test(issue)));
  store.data.courses[0].creditHours = null;
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), error => status(422)(error) && (error as GraduationError).issues.some(issue => /credit hours/.test(issue)));
});
test("103: rejects missing, duplicate, unknown and unpublished courses at finalization", async () => {
  const { store, service } = setup();
  const plan = await service.createPlan(advisor, validInput());
  store.data.published = store.data.published.filter(item => item.courseCode !== "B");
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), error => status(422)(error) && (error as GraduationError).issues.some(issue => /published/.test(issue)));
  assert.equal((await store.plan(plan.id))!.status, "privateDraft");
  const context = graduationContext(store.data, now);
  const issues = graduationIssues(store.data, context, { terms: [{ term: id(11), academicYear: "2026/2027", season: "Winter", courses: ["A", "A", "UNKNOWN"], termHours: 999 }], exitExamRequestId: null });
  for (const expression of [/more than once/, /not a remaining/, /Assign B/, /Assign C/]) assert.ok(issues.some(issue => expression.test(issue)));
});
test("103: same-term, later and failed prerequisites never count as passed", async () => {
  const { service, store } = setup();
  const input = validInput(); input.terms[0].courses.push("B"); input.terms[1].courses = [];
  const plan = await service.createPlan(advisor, input);
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), error => status(422)(error) && (error as GraduationError).issues.some(issue => /earlier term/.test(issue)));
  store.data.student!.academicRecord.completed[0].grade = "F";
  const corrected = await service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 });
  await assert.rejects(service.submitPlan(advisor, plan.id, corrected.version), error => status(422)(error) && (error as GraduationError).issues.some(issue => /requires PRE/.test(issue)));
});
test("103: standard/approved limits are recomputed, termHours from the client is never trusted", async () => {
  const { service, store } = setup();
  store.data.courses[0].creditHours = 30;
  await assert.rejects(service.createPlan(advisor, validInput()), status(422));
  store.data.approvals = [{ term: id(11), requestedHours: 2, courses: ["A"] }];
  const plan = await service.createPlan(advisor, validInput());
  assert.equal(plan.terms[0].termHours, 30);
  const submitted = await service.submitPlan(advisor, plan.id, 1);
  assert.equal(submitted.status, "submitted");
  await service.decidePlan(coordinator, plan.id, { version: submitted.version, decision: "accepted", note: "Approved course roadmap" });
  assert.equal((await service.getPlan(student, plan.id)).exitExamCourseCode, null);
});

test("credit selections allow exact limits, avoid counting the current course twice and release hours when moved", () => {
  const context = graduationContext(fixture(), now);
  context.courses.forEach(course => { course.prerequisites = []; course.availableTerms = context.terms.map(term => term.id); });
  context.courses[0].creditHours = 18;
  context.courses[1].creditHours = 10;
  const full = { A: id(11), B: id(11) };
  assert.equal(graduationSelectionIssue(context, full, "A", id(11)), null);
  assert.equal(graduationSelectionIssue(context, { A: id(11) }, "B", id(11)), null);
  assert.equal(graduationSelectionIssue(context, full, "C", id(11)), "Max credit hours reached");
  assert.equal(graduationSelectionIssue(context, full, "B", ""), null);
  assert.equal(graduationSelectionIssue(context, { A: id(11), B: "" }, "C", id(11)), null);
  assert.equal(graduationSelectionIssue(context, { A: id(11), B: id(12) }, "A", id(12)), "Max credit hours reached");
});
test("prerequisite selections require an assigned earlier term, using dates rather than dropdown order", () => {
  const context = graduationContext(fixture(), now);
  assert.match(graduationSelectionIssue(context, {}, "B", id(12))!, /Choose a term for A first/);
  assert.match(graduationSelectionIssue(context, { A: id(12) }, "B", id(11))!, /Cannot take B.*before finishing A/);
  assert.match(graduationSelectionIssue(context, { A: id(12) }, "B", id(12))!, /Cannot take B/);
  assert.equal(graduationSelectionIssue(context, { A: id(11) }, "B", id(12)), null);
  context.terms.reverse();
  assert.equal(graduationSelectionIssue(context, { A: id(11) }, "B", id(12)), null);
  assert.equal(graduationSelectionIssue(context, {}, "A", id(11)), null, "Passed PRE requires no new placement");
});

test("prerequisite edits cannot invalidate a placed dependent, and failed or unknown prerequisites are not passed", () => {
  const snapshot = fixture();
  const context = graduationContext(snapshot, now);
  context.courses.forEach(course => { course.availableTerms = context.terms.map(term => term.id); });
  const assignments = { A: id(11), B: id(12) };
  assert.match(graduationSelectionIssue(context, assignments, "A", "")!, /Choose a term for A first/);
  assert.match(graduationSelectionIssue(context, assignments, "A", id(13))!, /Cannot take B/);
  assert.equal(graduationSelectionIssue(context, assignments, "B", ""), null);
  snapshot.student!.academicRecord.completed[0].grade = "F";
  assert.match(graduationSelectionIssue(graduationContext(snapshot, now), {}, "A", id(11))!, /PRE to be completed first/);
  context.courses[0].prerequisites = ["UNKNOWN"];
  assert.match(graduationSelectionIssue(context, {}, "A", id(11))!, /UNKNOWN to be completed first/);
});

test("course selections reject unavailable terms and explain published alternatives", () => {
  const snapshot = fixture();
  snapshot.published = snapshot.published.filter(offering => !(offering.courseCode === "B" && offering.term === id(11)));
  const context = graduationContext(snapshot, now);
  assert.match(graduationSelectionIssue(context, { A: id(11) }, "B", id(11))!, /B cannot be taken in Winter 2026\/2027.*Available terms: Spring 2026\/2027/);
  assert.equal(graduationSelectionIssue(context, { A: id(11) }, "B", id(12)), null);
  context.courses[1].availableTerms = [];
  assert.match(graduationSelectionIssue(context, {}, "B", id(12))!, /No published offering is available/);
  assert.equal(graduationSelectionIssue(context, {}, "B", ""), null);
});

test("credit selections honor the applicable approved limit and reject over-limit draft writes without changing the saved plan", async () => {
  const { service, store } = setup();
  const plan = await service.createPlan(advisor, validInput());
  store.data.courses[0].creditHours = 30;
  await assert.rejects(service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 }), status(422));
  assert.equal((await store.plan(plan.id))!.terms[0].termHours, 10);
  assert.equal((await store.plan(plan.id))!.version, 1);
  store.data.approvals.push({ term: id(11), requestedHours: 2, courses: ["A"] });
  const context = graduationContext(store.data, now);
  assert.equal(graduationSelectionIssue(context, {}, "A", id(11)), null);
  const updated = await service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 });
  assert.equal(updated.terms[0].termHours, 30);
});
test("104–107: unfinished drafts save/update/delete only by their creator", async () => {
  const { service } = setup();
  const plan = await service.createPlan(advisor, { ...validInput(), terms: [] });
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), status(422));
  await assert.rejects(service.updatePlan(otherAdvisor, plan.id, { ...validInput(), version: 1 }), status(404));
  await assert.rejects(service.deletePlan(otherAdvisor, plan.id, 1), status(404));
  const updated = await service.updatePlan(advisor, plan.id, { ...validInput(), version: 1 });
  await assert.rejects(service.deletePlan(advisor, plan.id, 1), status(409));
  assert.deepEqual(await service.deletePlan(advisor, plan.id, updated.version), { deleted: true });
});
test("106: private drafts cannot be read or counted by Coordinator, student or other Advisor", async () => {
  const { service } = setup();
  const draft = await service.createPlan(advisor, { ...validInput(), terms: [] });
  for (const actor of [coordinator, student, otherAdvisor]) {
    await assert.rejects(service.getPlan(actor, draft.id), status(404));
    assert.equal((await service.listPlans(actor, { page: 1 })).total, 0);
    assert.equal((await service.listPlans(actor, { page: 1, status: "privateDraft" })).total, 0);
  }
});
test("107: submitted plans lock updates/deletion and use optimistic versions", async () => {
  const { service } = setup();
  const draft = await service.createPlan(advisor, validInput());
  const submitted = await service.submitPlan(advisor, draft.id, 1);
  assert.equal(submitted.version, 2);
  await assert.rejects(service.updatePlan(advisor, draft.id, { ...validInput(), version: 2 }), status(422));
  await assert.rejects(service.deletePlan(advisor, draft.id, 2), status(422));
  await assert.rejects(service.submitPlan(advisor, draft.id, 2), status(422));
});
test("108–109: exactly one failed course and a reason, duplicates blocked, Coordinator decision is final", async () => {
  const { service, store } = setup();
  const input = { studentId: student.studentId!, courseCode: "C", reason: "No valid placement remains before graduation; Coordinator must assess the available summer option." };
  store.data.student!.academicRecord.failed.push("B");
  await assert.rejects(service.createExit(advisor, input), status(422));
  store.data.student!.academicRecord.failed = ["C"];
  await assert.rejects(service.createExit(advisor, { ...input, courseCode: "B" }), status(422));
  const request = await service.createExit(advisor, input);
  await assert.rejects(service.createExit(otherAdvisor, input), status(409));
  await assert.rejects(service.decideExit(advisor, request.id, { version: 1, decision: "approved", note: "Not authorized" }), status(403));
  const approved = await service.decideExit(coordinator, request.id, { version: 1, decision: "approved", note: "Justification accepted" });
  assert.equal(approved.coordinatorNote, "Justification accepted");
  await assert.rejects(service.decideExit(coordinator, request.id, { version: 1, decision: "rejected", note: "A race" }), status(409));
});
test("107/109: only approved, matching exit exams replace a failed course", async () => {
  const { service } = setup();
  const exit = await service.createExit(advisor, { studentId: student.studentId!, courseCode: "C", reason: "Cannot repeat before graduation" });
  const input = validInput(); input.terms[2].courses = []; input.exitExamRequestId = exit.id;
  const plan = await service.createPlan(advisor, input);
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), status(422));
  await service.decideExit(coordinator, exit.id, { version: 1, decision: "approved", note: "Approved" });
  const submitted = await service.submitPlan(advisor, plan.id, 1);
  assert.equal(submitted.status, "submitted");
  await service.decidePlan(coordinator, plan.id, { version: submitted.version, decision: "accepted", note: "Approved course and exam roadmap" });
  assert.equal((await service.getPlan(student, plan.id)).exitExamCourseCode, "C");
});
test("109: rejected exit exam leaves the course mandatory for plan submission", async () => {
  const { service } = setup();
  const exit = await service.createExit(advisor, { studentId: student.studentId!, courseCode: "C", reason: "Unavailable" });
  await service.decideExit(coordinator, exit.id, { version: 1, decision: "rejected", note: "Use the published summer offering" });
  const input = validInput(); input.terms[2].courses = []; input.exitExamRequestId = exit.id;
  const plan = await service.createPlan(advisor, input);
  await assert.rejects(service.submitPlan(advisor, plan.id, 1), status(422));
});
test("110/113/114: submit, return privately, correct, resubmit and accept for the owning student", async () => {
  const { service } = setup();
  let plan = await service.createPlan(advisor, validInput());
  plan = await service.submitPlan(advisor, plan.id, plan.version);
  assert.equal((await service.listPlans(coordinator, { page: 1 })).total, 1);
  await assert.rejects(service.getPlan(student, plan.id), status(404));
  plan = await service.decidePlan(coordinator, plan.id, { version: plan.version, decision: "rejected", note: "Please check the roadmap" });
  assert.equal(plan.status, "privateDraft"); assert.equal(plan.reviews.length, 1);
  await assert.rejects(service.getPlan(coordinator, plan.id), status(404));
  assert.equal((await service.listPlans(coordinator, { page: 1 })).total, 0);
  plan = await service.updatePlan(advisor, plan.id, { ...validInput(), version: plan.version });
  plan = await service.submitPlan(advisor, plan.id, plan.version);
  plan = await service.decidePlan(coordinator, plan.id, { version: plan.version, decision: "accepted", note: "All requirements fit within one year" });
  assert.equal(plan.reviews.length, 2);
  assert.equal((await service.getPlan(student, plan.id)).context, null);
  assert.equal((await service.listPlans(student, { page: 1 })).total, 1);
  await assert.rejects(service.getPlan(otherStudent, plan.id), status(404));
  await assert.rejects(service.getPlan(otherAdvisor, plan.id), status(404));
});
test("113: acceptance rechecks live offerings and changed academic requirements", async () => {
  const { service, store } = setup();
  let plan = await service.createPlan(advisor, validInput()); plan = await service.submitPlan(advisor, plan.id, 1);
  store.data.student!.academicRecord.remaining.push("NEW");
  await assert.rejects(service.decidePlan(coordinator, plan.id, { version: plan.version, decision: "accepted", note: "Must recheck" }), status(422));
  assert.equal((await store.plan(plan.id))!.status, "submitted");
});
test("115: exit-exam history and response are scoped to the student and submitting Advisor", async () => {
  const { service } = setup();
  const exit = await service.createExit(advisor, { studentId: student.studentId!, courseCode: "C", reason: "Cannot repeat" });
  await service.decideExit(coordinator, exit.id, { version: 1, decision: "rejected", note: "Place the course in Summer" });
  assert.equal((await service.listExits(student, { page: 1 })).entries[0].coordinatorNote, "Place the course in Summer");
  assert.equal((await service.listExits(otherStudent, { page: 1 })).total, 0);
  assert.equal((await service.listExits(otherAdvisor, { page: 1 })).total, 0);
});
test("114: accepted plans retain the approved roadmap after later academic-record changes", async () => {
  const { service, store } = setup();
  let plan = await service.createPlan(advisor, validInput()); plan = await service.submitPlan(advisor, plan.id, 1);
  plan = await service.decidePlan(coordinator, plan.id, { version: plan.version, decision: "accepted", note: "Confirmed" });
  store.data.student!.academicRecord.remaining = [];
  const detail = await service.getPlan(advisor, plan.id);
  assert.equal(detail.context, null); assert.deepEqual(detail.plan.terms[0].courses, ["A"]); assert.equal(detail.plan.terms[0].termHours, 10);
});
test("all endpoints recheck active role/membership; Administrator and normal student cannot access", async () => {
  const { service, store } = setup();
  await assert.rejects(service.listPlans(null, { page: 1 }), status(401));
  await assert.rejects(service.listPlans(admin, { page: 1 }), status(403));
  store.people[0].inAdvisingSystem = false;
  await assert.rejects(service.context(advisor, student.studentId!), status(403));
  store.people[0].accountStatus = "inactive";
  await assert.rejects(service.listExits(advisor, { page: 1 }), status(401));
});
test("111–112: validates combined filters, real calendar dates, ranges, IDs and note requirements", () => {
  assert.equal(graduationQuerySchema.parse({ search: "  Mazen@guc.edu.eg  ", advisorId: advisor.userId, status: "submitted", fromDate: "2026-11-01", toDate: "2026-11-10" }).search, "Mazen@guc.edu.eg");
  for (const query of [{ fromDate: "2026-02-30" }, { fromDate: "2026-11-11", toDate: "2026-11-10" }, { page: "0" }, { advisorId: "bad" }, { search: "a".repeat(101) }]) assert.equal(graduationQuerySchema.safeParse(query).success, false);
  assert.equal(graduationDecisionSchema.safeParse({ version: 1, decision: "accepted", note: " " }).success, false);
  assert.equal(exitExamCreateSchema.safeParse({ studentId: student.studentId, courseCode: "C", reason: " " }).success, false);
  assert.equal(graduationCreateSchema.safeParse({ ...validInput(), termHours: 1 }).success, false);
});
test("HTTP: authentication, same origin, JSON/schema errors and private no-store responses", async () => {
  const { service } = setup();
  const handlers = (actor: GraduationActor | null) => createGraduationHandlers(async () => actor, service);
  const request = (body: string, origin = "http://localhost") => new Request("http://localhost/api/graduation-plans", { method: "POST", headers: { origin, "Content-Type": "application/json" }, body });
  assert.equal((await handlers(null).createPlan(request("{}"))).status, 401);
  assert.equal((await handlers(advisor).createPlan(request("{}", "http://attacker.example"))).status, 403);
  assert.equal((await handlers(advisor).createPlan(request("{"))).status, 400);
  const bad = await handlers(advisor).createPlan(request("{}")); assert.equal(bad.status, 400); assert.ok((await bad.json()).details);
  const created = await handlers(advisor).createPlan(request(JSON.stringify(validInput())));
  assert.equal(created.status, 201); assert.equal(created.headers.get("Cache-Control"), "private, no-store");
  const plan = (await created.json()).data;
  assert.equal((await handlers(coordinator).getPlan(new Request("http://localhost"), plan.id)).status, 404);
  assert.equal((await handlers(advisor).listPlans(new Request("http://localhost?status=submitted&status=accepted"))).status, 400);
});
test("exit candidates load automatically with Advisor authorization, duplicate exclusion and configured windows", async () => {
  const { service, store } = setup();
  assert.equal((await service.exitCandidates(advisor, { page: 1 })).total, 1);
  assert.equal((await service.exitCandidates(advisor, { page: 1, search: "123" })).total, 1);
  assert.equal((await service.exitCandidates(advisor, { page: 1, search: "777" })).total, 0);
  for (const actor of [coordinator, student, admin]) await assert.rejects(service.exitCandidates(actor, { page: 1 }), status(403));
  const request = await service.createExit(advisor, { studentId: student.studentId!, courseCode: "C", reason: "No valid repeat placement" });
  assert.equal((await service.exitCandidates(advisor, { page: 1 })).total, 0);
  store.exitsData = [request];
  assert.equal((await service.exitCandidates(advisor, { page: 1 })).total, 0);
  store.exitsData[0].status = "rejected";
  assert.equal((await service.exitCandidates(advisor, { page: 1 })).total, 1);
  store.data.student!.academicRecord.failed = ["B", "C"];
  assert.equal((await service.exitCandidates(advisor, { page: 1 })).total, 0);
  store.data.terms.pop();
  await assert.rejects(service.exitCandidates(advisor, { page: 1 }), status(422));
});

test("exit-candidate HTTP validates queries and rejects unauthenticated/other-role reads", async () => {
  const { service } = setup();
  const handler = (actor: GraduationActor | null) => createGraduationHandlers(async () => actor, service);
  assert.equal((await handler(null).exitCandidates(new Request("http://localhost/api/exit-exam-requests/eligible-students"))).status, 401);
  assert.equal((await handler(coordinator).exitCandidates(new Request("http://localhost/api/exit-exam-requests/eligible-students"))).status, 403);
  assert.equal((await handler(advisor).exitCandidates(new Request("http://localhost/api/exit-exam-requests/eligible-students?page=0"))).status, 400);
  const response = await handler(advisor).exitCandidates(new Request("http://localhost/api/exit-exam-requests/eligible-students?search=123"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await response.json()).data.entries[0].courseCode, "C");
});

test("navigation preserves existing features and adds only the permitted graduation workspaces", () => {
  for (const role of ["advisor", "coordinator", "advisingStudent"] as const) assert.ok(navigationForRole(role, "/").links.some(link => /graduation/.test(link.href)));
  for (const role of ["normalStudent", "administrator"] as const) assert.ok(!navigationForRole(role, "/").links.some(link => /graduation|exit-exams/.test(link.href)));
  assert.ok(navigationForRole("coordinator", "/").links.some(link => link.href === "/coordinator/workflow"));
});
