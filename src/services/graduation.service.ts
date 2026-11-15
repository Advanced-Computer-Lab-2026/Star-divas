import { GRADUATION_PAGE_SIZE } from "@/constants/graduation";
import type { ExitExamRequest, GraduationActor, GraduationContext, GraduationInput, GraduationPlan, GraduationQuery, GraduationRepository, GraduationSnapshot, GraduationStore, GraduationUpdate } from "@/types/graduation.types";
import { graduationContext, graduationIssues, graduationWindow, plannedGraduationTerms, remainingGraduationCodes } from "@/utils/graduation.utils";

export class GraduationError extends Error {
  constructor(message: string, public readonly status: number, public readonly issues: string[] = []) { super(message); this.name = "GraduationError"; }
}
const missing = () => new GraduationError("This record is unavailable.", 404);
const stale = () => new GraduationError("This record changed. Reload it before trying again.", 409);

export class GraduationService {
  constructor(private readonly repository: GraduationRepository, private readonly now: () => Date = () => new Date()) {}

  private async actor(actor: GraduationActor | null, store: GraduationStore, roles = ["advisor", "coordinator", "advisingStudent"]) {
    if (!actor) throw new GraduationError("Sign in to continue.", 401);
    const live = await store.account(actor.userId);
    if (!live || live.accountStatus !== "active") throw new GraduationError("Sign in to continue.", 401);
    if (!roles.includes(live.role) || (live.role === "advisor" && !live.inAdvisingSystem)) {
      throw new GraduationError("You do not have access to this graduation workspace.", 403);
    }
    return live;
  }
  private async snapshot(studentId: string, store: GraduationStore) {
    const snapshot = await store.snapshot(studentId);
    const student = snapshot.student;
    if (!student) throw new GraduationError("The advising student's academic record is unavailable.", 404);
    if (!Number.isInteger(student.currentSemester) || student.currentSemester < 1 || !Number.isFinite(student.gpa)) {
      throw new GraduationError("Complete the student's semester and GPA before planning graduation.", 422);
    }
    student.academicRecord = {
      completedHours: student.academicRecord.completedHours ?? 0,
      completed: student.academicRecord.completed ?? [], current: student.academicRecord.current ?? [],
      remaining: student.academicRecord.remaining ?? [], failed: student.academicRecord.failed ?? [], unattended: student.academicRecord.unattended ?? [],
    };
    return snapshot;
  }
  private readablePlan(actor: GraduationActor, plan: GraduationPlan | null): asserts plan is GraduationPlan {
    if (!plan || (actor.role === "advisor" && plan.advisorId !== actor.userId) ||
      (actor.role === "coordinator" && !["submitted", "accepted"].includes(plan.status)) ||
      (actor.role === "advisingStudent" && (plan.studentId !== actor.studentId || plan.status !== "accepted"))) throw missing();
  }
  private editable(actor: GraduationActor, plan: GraduationPlan, version: number) {
    if (plan.advisorId !== actor.userId) throw missing();
    if (plan.status !== "privateDraft") throw new GraduationError("Only a private draft can be edited or deleted.", 422);
    if (plan.version !== version) throw stale();
  }
  private draftTerms(context: GraduationContext, input: Pick<GraduationInput, "terms" | "exitExamRequestId">) {
    const codes = new Set<string>();
    for (const term of input.terms) {
      if (!context.terms.some(item => item.id === term.term)) throw new GraduationError("Choose a term in this plan's three-season window.", 422);
      for (const code of term.courses) {
        if (codes.has(code) || !context.courses.some(course => course.code === code)) throw new GraduationError("Assign each remaining course at most once.", 422);
        codes.add(code);
      }
    }
    if (input.exitExamRequestId && !context.exitExams.some(item => item.id === input.exitExamRequestId)) throw new GraduationError("Choose an exit-exam request for this student.", 422);
    const terms = plannedGraduationTerms(context, input.terms);
    const creditIssues = terms.filter(term => term.termHours > context.terms.find(item => item.id === term.term)!.creditLimit)
      .map(term => `Max credit hours reached for ${term.season} ${term.academicYear}.`);
    if (creditIssues.length) throw new GraduationError("The selected courses exceed the term's credit-hour limit.", 422, creditIssues);
    return terms;
  }
  private finalize(snapshot: GraduationSnapshot, context: GraduationContext, plan: GraduationPlan) {
    const issues = graduationIssues(snapshot, context, plan);
    if (!context.courses.length) issues.push("No remaining courses are recorded for this student.");
    if (issues.length) throw new GraduationError("The graduation plan needs corrections before it can be finalized.", 422, issues);
  }

  async context(actor: GraduationActor | null, studentId: string) {
    const live = await this.actor(actor, this.repository, ["advisor"]);
    const existing = await this.repository.planForStudent(studentId);
    const snapshot = await this.snapshot(studentId, this.repository);
    return { ...graduationContext(snapshot, this.now()), hasExistingPlan: Boolean(existing),
      existingPlanId: existing?.advisorId === live.userId ? existing.id : null };
  }
  async listPlans(actor: GraduationActor | null, query: GraduationQuery) {
    const live = await this.actor(actor, this.repository);
    const scope = live.role === "advisor" ? { advisorId: live.userId } : live.role === "coordinator" ? { submittedOnly: true } : { studentId: live.studentId, acceptedOnly: true };
    if (live.role === "advisingStudent" && !live.studentId) throw missing();
    const result = await this.repository.plans(scope, query);
    return { ...result, page: query.page, totalPages: Math.max(1, Math.ceil(result.total / GRADUATION_PAGE_SIZE)) };
  }
  async getPlan(actor: GraduationActor | null, id: string) {
    const live = await this.actor(actor, this.repository);
    const plan = await this.repository.plan(id);
    this.readablePlan(live, plan);
    if (live.role === "advisingStudent" || plan.status === "accepted") {
      const exit = plan.exitExamRequestId ? await this.repository.exit(plan.exitExamRequestId) : null;
      return { plan, context: null, issues: [] as string[], exitExamCourseCode: exit?.courseCode ?? null };
    }
    const snapshot = await this.snapshot(plan.studentId, this.repository);
    const context = graduationContext(snapshot, this.now(), plan.horizonStartTerm);
    return { plan, context, issues: graduationIssues(snapshot, context, plan) };
  }
  async createPlan(actor: GraduationActor | null, input: GraduationInput) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["advisor"]);
      const existing = await store.planForStudent(input.studentId);
      if (existing) throw new GraduationError("A graduation plan already exists for this student. Open the existing plan to continue.", 409);
      const snapshot = await this.snapshot(input.studentId, store);
      const context = graduationContext(snapshot, this.now());
      if (!context.terms.length) throw new GraduationError(context.issues[0], 422);
      const now = this.now().toISOString();
      return store.insertPlan({ studentId: input.studentId, advisorId: live.userId, status: "privateDraft",
        horizonStartTerm: context.terms[0].id, terms: this.draftTerms(context, input), exitExamRequestId: input.exitExamRequestId,
        version: 1, reviews: [], coordinatorNote: null, reviewedBy: null, reviewedAt: null, submittedAt: null, createdAt: now, updatedAt: now });
    });
  }
  async updatePlan(actor: GraduationActor | null, id: string, input: GraduationUpdate) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["advisor"]);
      const plan = await store.plan(id);
      if (!plan) throw missing();
      this.editable(live, plan, input.version);
      const snapshot = await this.snapshot(plan.studentId, store);
      const context = graduationContext(snapshot, this.now(), plan.horizonStartTerm);
      const result = await store.updatePlan({ ...plan, terms: this.draftTerms(context, input), exitExamRequestId: input.exitExamRequestId }, "privateDraft", input.version);
      if (!result) throw stale();
      return result;
    });
  }
  async deletePlan(actor: GraduationActor | null, id: string, version: number) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["advisor"]);
      const plan = await store.plan(id);
      if (!plan) throw missing();
      this.editable(live, plan, version);
      if (!await store.deletePlan(id, live.userId, version)) throw stale();
      return { deleted: true };
    });
  }
  async submitPlan(actor: GraduationActor | null, id: string, version: number) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["advisor"]);
      const plan = await store.plan(id);
      if (!plan) throw missing();
      this.editable(live, plan, version);
      const snapshot = await this.snapshot(plan.studentId, store);
      const context = graduationContext(snapshot, this.now(), plan.horizonStartTerm);
      this.finalize(snapshot, context, plan);
      const result = await store.updatePlan({ ...plan, terms: plannedGraduationTerms(context, plan.terms), status: "submitted", submittedAt: this.now().toISOString(),
        coordinatorNote: null, reviewedAt: null, reviewedBy: null }, "privateDraft", version);
      if (!result) throw stale();
      return result;
    });
  }
  async decidePlan(actor: GraduationActor | null, id: string, input: { version: number; decision: "accepted" | "rejected"; note: string }) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["coordinator"]);
      const plan = await store.plan(id);
      this.readablePlan(live, plan);
      if (plan.status !== "submitted" || plan.version !== input.version) throw stale();
      if (input.decision === "accepted") {
        const snapshot = await this.snapshot(plan.studentId, store);
        const context = graduationContext(snapshot, this.now(), plan.horizonStartTerm);
        this.finalize(snapshot, context, plan);
        plan.terms = plannedGraduationTerms(context, plan.terms);
      }
      const now = this.now().toISOString();
      const result = await store.updatePlan({ ...plan, status: input.decision === "rejected" ? "privateDraft" : "accepted",
        coordinatorNote: input.note, reviewedBy: live.userId, reviewedAt: now,
        reviews: [...plan.reviews, { decision: input.decision, note: input.note, by: live.userId, at: now }] }, "submitted", input.version);
      if (!result) throw stale();
      return result;
    });
  }
  async exitCandidates(actor: GraduationActor | null, query: Pick<GraduationQuery, "page" | "search">) {
    await this.actor(actor, this.repository, ["advisor"]);
    const window = graduationWindow({ terms: await this.repository.planningTerms() }, this.now());
    if (window.issues.length || window.terms.length !== 3) throw new GraduationError("Configure the next three terms before requesting an exit exam.", 422, window.issues);
    const result = await this.repository.exitCandidates(query, window.terms[0].id);
    return { ...result, page: query.page, totalPages: Math.max(1, Math.ceil(result.total / GRADUATION_PAGE_SIZE)) };
  }
  async listExits(actor: GraduationActor | null, query: GraduationQuery) {
    const live = await this.actor(actor, this.repository);
    const scope = live.role === "advisor" ? { advisorId: live.userId } : live.role === "advisingStudent" ? { studentId: live.studentId } : {};
    if (live.role === "advisingStudent" && !live.studentId) throw missing();
    const result = await this.repository.exits(scope, query);
    return { ...result, page: query.page, totalPages: Math.max(1, Math.ceil(result.total / GRADUATION_PAGE_SIZE)) };
  }
  private exitEligible(snapshot: GraduationSnapshot, courseCode: string) {
    const remaining = remainingGraduationCodes(snapshot);
    const failed = [...new Set(snapshot.student!.academicRecord.failed)].filter(code => remaining.includes(code));
    if (failed.length !== 1 || failed[0] !== courseCode) throw new GraduationError("An exit exam requires exactly one remaining failed course, matching the requested course.", 422);
  }
  async createExit(actor: GraduationActor | null, input: { studentId: string; courseCode: string; reason: string }) {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["advisor"]);
      const snapshot = await this.snapshot(input.studentId, store);
      this.exitEligible(snapshot, input.courseCode);
      const context = graduationContext(snapshot, this.now());
      const term = context.terms[0];
      if (!term || context.issues.length) throw new GraduationError("Configure the next three terms before requesting an exit exam.", 422, context.issues);
      if (snapshot.exits.some(item => item.courseCode === input.courseCode && item.term === term.id && ["pending", "approved"].includes(item.status))) {
        throw new GraduationError("A pending or approved exit-exam request already covers this course and planning window.", 409);
      }
      const course = snapshot.courses.find(item => item.code === input.courseCode);
      if (!course?._id) throw new GraduationError("The failed course needs a catalogue entry.", 422);
      // The Advisor attests why published placements cannot be used; the Coordinator assesses that explanation.
      return store.insertExit({ studentId: input.studentId, advisorId: live.userId, term: term.id, academicYear: term.academicYear, season: term.season,
        courseId: String(course._id), courseCode: course.code, reason: input.reason, status: "pending", coordinatorNote: null, resolvedBy: null,
        submittedAt: this.now().toISOString(), resolvedAt: null, version: 1 });
    });
  }
  async decideExit(actor: GraduationActor | null, id: string, input: { version: number; decision: "approved" | "rejected"; note: string }): Promise<ExitExamRequest> {
    return this.repository.transaction(async store => {
      const live = await this.actor(actor, store, ["coordinator"]);
      const request = await store.exit(id);
      if (!request) throw missing();
      if (request.status !== "pending" || request.version !== input.version) throw stale();
      if (input.decision === "approved") this.exitEligible(await this.snapshot(request.studentId, store), request.courseCode);
      const result = await store.updateExit({ ...request, status: input.decision, coordinatorNote: input.note, resolvedBy: live.userId, resolvedAt: this.now().toISOString() }, input.version);
      if (!result) throw stale();
      return result;
    });
  }
}
