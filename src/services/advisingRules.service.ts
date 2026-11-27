import "server-only";
import mongoose from "mongoose";
import type { IUserDocument } from "@/models/User";
import {
  advisingRulesRepository,
  AdvisingRulesRepository,
  type RulesSchedule,
  type RulesTerm,
  type StoredSelection,
} from "@/repositories/advisingRules.repository";
import { mandatoryCourseRemovalRepository } from "@/repositories/mandatoryCourseRemoval.repository";
import { termRepository, TermRepository } from "@/repositories/term.repository";
import { userRepository, UserRepository } from "@/repositories/user.repository";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import { AdvisingRulesError } from "@/services/advisingRules.errors";
import { deriveStudentWorkflow } from "@/services/student-workflow";
import type { AdvisingRulesIssue, AdvisingRulesView } from "@/types/advisingRules.types";
import {
  bachelorEligibility,
  companionKind,
  BACHELOR_COMPANION_LIMIT,
  BACHELOR_CORE_LIMIT,
  BACHELOR_HUMANITY_LIMIT,
  creditAllowance,
  offeredInSeason,
  placementForMajor,
  prerequisitesMet,
  removalReasonAllowed,
  sumCreditHours,
  withinProgression,
  type RulesCourse,
} from "@/utils/advisingRules.utils";
import { isDeadlinePassed } from "@/utils/termDates";
import type { MandatoryRemovalReason } from "@/constants";

const EDITABLE_STATUSES = new Set(["draft", "reopened"]);

function assertActor(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new AdvisingRulesError("Authentication required", 401);
  }
}

export class AdvisingRulesService {
  constructor(
    private readonly rules: AdvisingRulesRepository = advisingRulesRepository,
    private readonly users: UserRepository = userRepository,
    private readonly terms: TermRepository = termRepository
  ) {}

  async getRules(studentId: string, actor: IUserDocument | null, termId?: string): Promise<AdvisingRulesView> {
    const loaded = await this.load(studentId, actor, termId);
    return this.compose(loaded);
  }

  async saveMandatoryCourses(
    studentId: string,
    actor: IUserDocument | null,
    input: { termId?: string; courseCodes: string[] }
  ): Promise<AdvisingRulesView> {
    const loaded = await this.load(studentId, actor, input.termId);
    this.assertEditor(loaded.actor);
    const term = this.requireTerm(loaded.term);
    this.assertAdvisingOpen(term);
    const allowed = new Set(loaded.mandatory.map((course) => course.code));
    const unique = [...new Set(input.courseCodes)];
    const unknown = unique.filter((code) => !allowed.has(code));
    if (unknown.length > 0) {
      throw new AdvisingRulesError(`These courses are not mandatory: ${unknown.join(", ")}`, 422);
    }
    return this.mutate(loaded, term, (schedule) => {
      const kept = schedule.selectedCourses.filter((course) => course.inclusion !== "mandatory");
      const selectedCourses = [
        ...kept,
        ...unique.map((courseCode) => ({ courseCode, inclusion: "mandatory" as const })),
      ];
      return { ...schedule, selectedCourses, assignedSlots: this.dropReleasedSlots(schedule, selectedCourses) };
    });
  }

  async saveBachelorProject(
    studentId: string,
    actor: IUserDocument | null,
    input: { termId?: string; season?: "Winter" | "Spring"; companionCodes?: string[]; remove?: boolean }
  ): Promise<AdvisingRulesView> {
    const loaded = await this.load(studentId, actor, input.termId);
    this.assertEditor(loaded.actor);
    const term = this.requireTerm(loaded.term);
    this.assertAdvisingOpen(term);
    if (!loaded.eligibility.eligible) {
      throw new AdvisingRulesError(loaded.eligibility.explanation, 422);
    }
    if (input.remove) {
      return this.mutate(loaded, term, (schedule) => {
        const selectedCourses = schedule.selectedCourses.filter((course) => course.inclusion !== "bachelorCompanion");
        return {
          ...schedule,
          hasBachelorProject: false,
          bachelorProjectSeason: null,
          selectedCourses,
          assignedSlots: this.dropReleasedSlots(schedule, selectedCourses),
        };
      });
    }
    if (input.season !== "Winter" && input.season !== "Spring") {
      throw new AdvisingRulesError("Choose Winter or Spring for the bachelor project.", 422);
    }
    const companions = this.checkedCompanions(loaded.catalogue, input.companionCodes ?? [], loaded.record.completed);
    return this.mutate(loaded, term, (schedule) => {
      const kept = schedule.selectedCourses.filter((course) => course.inclusion !== "bachelorCompanion");
      const selectedCourses = [
        ...kept,
        ...companions.map((course) => ({ courseCode: course.code, inclusion: "bachelorCompanion" as const })),
      ];
      return {
        ...schedule,
        hasBachelorProject: true,
        bachelorProjectSeason: input.season ?? null,
        selectedCourses,
        assignedSlots: this.dropReleasedSlots(schedule, selectedCourses),
      };
    });
  }

  async requestRemoval(
    studentId: string,
    actor: IUserDocument | null,
    input: { termId?: string; courseCode: string; reason: MandatoryRemovalReason; explanation: string }
  ): Promise<AdvisingRulesView> {
    const loaded = await this.load(studentId, actor, input.termId);
    assertActor(loaded.actor);
    if (loaded.actor.role !== "advisor") {
      throw new AdvisingRulesError("Only an Advisor can request removal of a mandatory course.", 403);
    }
    const term = this.requireTerm(loaded.term);
    this.assertAdvisingOpen(term);
    const course = loaded.mandatory.find((item) => item.code === input.courseCode);
    if (!course) throw new AdvisingRulesError("That course is not on the mandatory list.", 422);
    const reasonError = removalReasonAllowed(input.reason, {
      failedCount: loaded.record.failed.length,
      completedHours: loaded.record.completedHours,
    });
    if (reasonError) throw new AdvisingRulesError(reasonError, 422);
    const document = await this.rules.findCourseDocument(course.code);
    if (!document) throw new AdvisingRulesError("That course is not in the catalogue.", 422);

    await this.rules.prepareRemovalNotifications();
    const session = await mongoose.startSession();
    try {
      let created = false;
      await session.withTransaction(async () => {
        const row = await this.rules.createRemoval(
          {
            studentId,
            advisorId: loaded.actor._id.toString(),
            term,
            courseId: document._id.toString(),
            courseCode: course.code,
            reason: input.reason,
            explanation: input.explanation.trim(),
          },
          session
        );
        created = Boolean(row);
      });
      if (!created) {
        throw new AdvisingRulesError("A removal request for this course is already pending.", 409);
      }
    } finally {
      await session.endSession();
    }
    return this.getRules(studentId, actor, term.id);
  }

  async listRemovals(
    actor: IUserDocument | null,
    query: { search?: string; advisorId?: string; status?: string; fromDate?: string; toDate?: string }
  ) {
    this.assertCoordinator(actor);
    const [rows, advisors] = await Promise.all([
      this.rules.listRemovals(query),
      this.rules.listActiveAdvisors(),
    ]);
    return { rows, advisors };
  }

  async getRemoval(actor: IUserDocument | null, id: string) {
    this.assertCoordinator(actor);
    const row = await this.rules.findRemoval(id);
    if (!row) throw new AdvisingRulesError("Removal request not found", 404);
    return row;
  }

  async decideRemoval(
    actor: IUserDocument | null,
    id: string,
    input: { status: "approved" | "rejected"; note: string }
  ) {
    this.assertCoordinator(actor);
    const session = await mongoose.startSession();
    try {
      let found = false;
      await session.withTransaction(async () => {
        const row = await this.rules.decideRemoval(
          { id, status: input.status, note: input.note.trim(), coordinatorId: actor._id.toString() },
          session
        );
        found = Boolean(row);
      });
      if (!found) throw new AdvisingRulesError("Only a pending request can be approved or rejected.", 409);
    } finally {
      await session.endSession();
    }
    return this.getRemoval(actor, id);
  }

  private assertCoordinator(actor: IUserDocument | null): asserts actor is IUserDocument {
    assertActor(actor);
    if (actor.role !== "coordinator") {
      throw new AdvisingRulesError("Only a Coordinator can review mandatory-course removal requests.", 403);
    }
  }

  private async load(studentId: string, actor: IUserDocument | null, termId?: string) {
    assertActor(actor);
    if (!["advisor", "coordinator", "administrator"].includes(actor.role)) {
      throw new AdvisingRulesError("Your role cannot open advising rules.", 403);
    }
    if (isRemovedAdvisor(actor)) throw new AdvisingRulesError(REMOVED_ADVISOR_MESSAGE, 403);
    const target = await this.users.findByStudentId(studentId);
    if (!target || target.role !== "advisingStudent") {
      throw new AdvisingRulesError("Advising student not found", 404);
    }
    const record = target.academicRecord;
    if (!record) throw new AdvisingRulesError("Student academic record is incomplete", 404);
    const terms = await this.rules.listTerms();
    const term = await this.pickTerm(terms, termId);
    const [catalogue, schedule, pendingCodes, approvedCodes, offerings, appliedExtraHours, workflowEvents] = await Promise.all([
      this.rules.loadCatalogue(),
      term ? this.rules.findSchedule(studentId, term.id) : Promise.resolve(null),
      term ? this.rules.pendingRemovalCodes(studentId, term.id) : Promise.resolve([]),
      term ? mandatoryCourseRemovalRepository.findApprovedCourseCodes(studentId, term.id) : Promise.resolve([]),
      term ? this.rules.publishedOfferings(term.id) : Promise.resolve([]),
      term ? this.rules.findAppliedExtraHours(studentId, term.id) : Promise.resolve(0),
      term
        ? this.rules.workflowEvents(studentId, term.id)
        : Promise.resolve({ slotChangeRequests: [], approvalRequests: [], extraHoursRequests: [] }),
    ]);
    const completed = (record.completed ?? []).map((attempt) => attempt.code);
    const approved = new Set(approvedCodes);
    const mandatory = this.mandatoryCourses(catalogue, record.failed ?? [], record.unattended ?? [], approved);
    const eligibility = bachelorEligibility({
      major: target.major,
      courses: catalogue,
      completedCodes: completed,
      failedCodes: record.failed ?? [],
    });
    const allowance = creditAllowance({
      semester: target.currentSemester,
      gpa: target.gpa,
      advisingReason: target.advisingReason,
      academicStanding: target.academicStanding,
    });
    return {
      actor,
      target,
      record: {
        completedHours: record.completedHours ?? 0,
        completed,
        current: record.current ?? [],
        failed: record.failed ?? [],
        unattended: record.unattended ?? [],
      },
      terms,
      term,
      catalogue,
      schedule,
      pendingCodes,
      mandatory,
      eligibility,
      allowance,
      offerings,
      appliedExtraHours,
      workflowEvents,
    };
  }

  private async pickTerm(terms: RulesTerm[], termId?: string): Promise<RulesTerm | null> {
    if (termId) {
      const match = terms.find((term) => term.id === termId);
      if (!match) throw new AdvisingRulesError("Academic term not found", 404);
      return match;
    }
    const advising = await this.terms.findAdvisingTerm();
    const current = advising ?? (await this.terms.findCurrent());
    if (current) {
      const match = terms.find((term) => term.id === current._id.toString());
      if (match) return match;
    }
    return terms[0] ?? null;
  }

  private mandatoryCourses(
    catalogue: RulesCourse[],
    failed: string[],
    unattended: string[],
    approved: Set<string>
  ): RulesCourse[] {
    const byCode = new Map(catalogue.map((course) => [course.code, course]));
    const codes = new Set<string>();
    for (const code of [...failed, ...unattended]) {
      if (!approved.has(code)) codes.add(code);
    }
    return [...codes]
      .map((code) => byCode.get(code) ?? {
        code,
        title: "Catalogue information unavailable",
        creditHours: null,
        courseType: "core" as const,
        lectureHours: 0,
        tutorialHours: 0,
        labHours: 0,
        prerequisites: [],
        offeringSeasons: [],
        placements: [],
      })
      .sort((left, right) => left.code.localeCompare(right.code));
  }

  private compose(
    loaded: Awaited<ReturnType<AdvisingRulesService["load"]>>
  ): AdvisingRulesView {
    const schedule = loaded.schedule;
    const selected = new Map((schedule?.selectedCourses ?? []).map((course) => [course.courseCode, course.inclusion]));
    const mandatorySelected = loaded.mandatory.filter((course) => selected.get(course.code) === "mandatory");
    const mandatoryHours = sumCreditHours(mandatorySelected);
    const allowanceHours = loaded.allowance.hours;
    const remainingHours =
      allowanceHours === null ? null : Math.max(0, allowanceHours - mandatoryHours.hours);
    const hoursBlocked = remainingHours === 0;
    const pending = new Set(loaded.pendingCodes);
    const validation = this.validationIssues(loaded, schedule);
    const workflowStatus = deriveStudentWorkflow({
      studentType: "advisingStudent",
      schedule: schedule ? { status: schedule.status, isValid: validation.isValid } : null,
      slotChangeRequests: loaded.workflowEvents.slotChangeRequests,
      approvalRequests: loaded.workflowEvents.approvalRequests,
      extraHoursRequests: loaded.workflowEvents.extraHoursRequests,
    }).status;
    const completed = new Set(loaded.record.completed);
    const current = new Set(loaded.record.current);
    const mandatorySet = new Set(loaded.mandatory.map((course) => course.code));
    const editable = this.canEditSchedule(loaded.actor, schedule, loaded.term);
    return {
      student: {
        studentId: loaded.target.studentId ?? "",
        fullName: loaded.target.fullName,
        major: loaded.target.major ?? null,
        gpa: loaded.target.gpa ?? null,
        currentSemester: loaded.target.currentSemester ?? null,
        completedHours: loaded.record.completedHours,
        advisingReason: loaded.target.advisingReason ?? null,
      },
      term: loaded.term
        ? { id: loaded.term.id, academicYear: loaded.term.academicYear, season: loaded.term.season }
        : null,
      terms: loaded.terms.map((term) => ({
        id: term.id,
        academicYear: term.academicYear,
        season: term.season,
      })),
      allowance: loaded.allowance,
      schedule: {
        id: schedule?.id ?? null,
        status: schedule?.status ?? null,
        workflowStatus,
        hasBachelorProject: schedule?.hasBachelorProject === true,
        bachelorProjectSeason: schedule?.bachelorProjectSeason ?? null,
        mandatoryHours: mandatoryHours.hours,
        remainingHours,
        hoursBlocked,
      },
      bachelorEligibility: loaded.eligibility,
      mandatoryCourses: loaded.mandatory.map((course) => ({
        code: course.code,
        title: course.title,
        creditHours: course.creditHours,
        reasons: [
          ...(loaded.record.failed.includes(course.code) ? ["failed"] : []),
          ...(loaded.record.unattended.includes(course.code) ? ["unattended"] : []),
        ],
        selected: selected.get(course.code) === "mandatory",
        removalPending: pending.has(course.code),
      })),
      companionCourses: (schedule?.selectedCourses ?? [])
        .filter((course) => course.inclusion === "bachelorCompanion")
        .map((course) => this.courseRow(loaded.catalogue, course.courseCode)),
      companionChoices: loaded.catalogue
        .filter((course) => {
          if (!companionKind(course)) return false;
          if (selected.get(course.code) === "bachelorCompanion") return true;
          if (completed.has(course.code) || current.has(course.code) || mandatorySet.has(course.code)) return false;
          return prerequisitesMet(course, completed);
        })
        .map((course) => ({
          code: course.code,
          title: course.title,
          creditHours: course.creditHours,
          kind: companionKind(course) ?? undefined,
          selected: selected.get(course.code) === "bachelorCompanion",
        }))
        .sort((left, right) => left.code.localeCompare(right.code)),
      eligibleCourses: this.eligibleCourses(loaded, selected),
      validation,
      canEdit: editable,
      canRequestRemoval: loaded.actor.role === "advisor" && editable,
      actorRole: loaded.actor.role,
    };
  }

  private eligibleCourses(
    loaded: Awaited<ReturnType<AdvisingRulesService["load"]>>,
    selected: Map<string, string>
  ) {
    if (!loaded.term || !loaded.target.major || loaded.target.currentSemester === undefined) return [];
    const completed = new Set(loaded.record.completed);
    const current = new Set(loaded.record.current);
    const mandatory = new Set(loaded.mandatory.map((course) => course.code));
    const published = new Set(loaded.offerings.map((offering) => offering.courseCode));
    return loaded.catalogue
      .filter((course) => {
        if (completed.has(course.code) || current.has(course.code) || mandatory.has(course.code)) return false;
        if (selected.get(course.code) === "bachelorCompanion") return false;
        if (!prerequisitesMet(course, completed)) return false;
        if (!offeredInSeason(course.offeringSeasons, loaded.term!.season)) return false;
        if (!published.has(course.code)) return false;
        if (!withinProgression(course, loaded.target.major!, loaded.target.currentSemester!)) return false;
        return true;
      })
      .map((course) => ({
        code: course.code,
        title: course.title,
        creditHours: course.creditHours,
        prerequisites: course.prerequisites,
        semester: placementForMajor(course, loaded.target.major)?.semester ?? null,
      }))
      .sort((left, right) => (left.semester ?? 0) - (right.semester ?? 0) || left.code.localeCompare(right.code));
  }

  private validationIssues(
    loaded: Awaited<ReturnType<AdvisingRulesService["load"]>>,
    schedule: RulesSchedule | null
  ): { isValid: boolean; issues: AdvisingRulesIssue[] } {
    if (!schedule) return { isValid: false, issues: [] };
    const issues: AdvisingRulesIssue[] = [];
    const byCode = new Map(loaded.catalogue.map((course) => [course.code, course]));
    const selectedCodes = new Set(schedule.selectedCourses.map((course) => course.courseCode));
    for (const course of loaded.mandatory) {
      if (!selectedCodes.has(course.code)) {
        issues.push({ code: "missing-mandatory", message: `${course.code} is mandatory and is not on this draft.` });
      }
    }
    const offeringByCode = new Map(loaded.offerings.map((offering) => [offering.courseCode, offering]));
    for (const code of selectedCodes) {
      const course = byCode.get(code);
      if (!course) {
        issues.push({ code: "missing-credit-hours", message: `${code} is not in the course catalogue.` });
        continue;
      }
      if (typeof course.creditHours !== "number") {
        issues.push({ code: "missing-credit-hours", message: `${code} has no credit hours recorded.` });
      }
      const completed = new Set(loaded.record.completed);
      const unmet = course.prerequisites.filter((prerequisite) => prerequisite !== "X" && !completed.has(prerequisite));
      if (unmet.length > 0) {
        issues.push({ code: "prerequisite", message: `${code} is missing prerequisites: ${unmet.join(", ")}.` });
      }
      const offering = offeringByCode.get(code);
      if (!offering) {
        issues.push({ code: "unpublished-offering", message: `${code} has no published offering in this term.` });
      }
      const assignedTypes = new Set(
        schedule.assignedSlots
          .filter((slot) => slot.courseCode === code)
          .map((slot) => slot.type.toLowerCase())
      );
      for (const [hours, type] of [
        [course.lectureHours, "lecture"],
        [course.tutorialHours, "tutorial"],
        [course.labHours, "lab"],
      ] as const) {
        if (hours > 0 && !assignedTypes.has(type)) {
          issues.push({ code: "missing-slot", message: `${code} is missing a ${type} slot.` });
        }
      }
    }
    for (const slot of schedule.assignedSlots) {
      const offering = offeringByCode.get(slot.courseCode);
      const published = offering?.slots.find((item) => item.slotId === slot.slotId);
      if (!published) {
        issues.push({
          code: "unpublished-offering",
          message: `${slot.courseCode} slot ${slot.slotId} is not on a published offering.`,
        });
      } else if (published.assignedCount > published.maxCapacity || published.remainingCapacity < 0) {
        issues.push({ code: "capacity", message: `${slot.courseCode} slot ${slot.slotId} is over capacity.` });
      }
    }
    const slots = [...schedule.assignedSlots].sort((left, right) => left.day.localeCompare(right.day) || left.startTime.localeCompare(right.startTime));
    for (let index = 0; index < slots.length; index += 1) {
      for (let other = index + 1; other < slots.length; other += 1) {
        if (slots[index].day !== slots[other].day) continue;
        if (slots[index].startTime < slots[other].endTime && slots[other].startTime < slots[index].endTime) {
          issues.push({
            code: "clash",
            message: `${slots[index].courseCode} clashes with ${slots[other].courseCode} on ${slots[index].day}.`,
          });
        }
      }
    }
    const counted = schedule.selectedCourses
      .map((course) => byCode.get(course.courseCode))
      .filter((course): course is RulesCourse => Boolean(course));
    const hours = sumCreditHours(counted);
    const effectiveLimit =
      loaded.allowance.hours === null
        ? null
        : loaded.allowance.canIncrease
          ? loaded.allowance.hours + loaded.appliedExtraHours
          : loaded.allowance.hours;
    if (effectiveLimit !== null && hours.hours > effectiveLimit) {
      issues.push({
        code: "credit-hours",
        message: !loaded.allowance.canIncrease
          ? `Selected courses use ${hours.hours} hours. A probation allowance of ${loaded.allowance.hours} hours cannot be increased.`
          : loaded.appliedExtraHours > 0
            ? `Selected courses use ${hours.hours} hours, above the ${effectiveLimit}-hour total (${loaded.allowance.hours}-hour allowance plus ${loaded.appliedExtraHours} approved extra hours).`
            : `Selected courses use ${hours.hours} hours, above the ${loaded.allowance.hours}-hour allowance, and no approved extra hours are recorded.`,
      });
    }
    return { isValid: issues.length === 0, issues };
  }

  private courseRow(catalogue: RulesCourse[], code: string) {
    const course = catalogue.find((item) => item.code === code);
    return {
      code,
      title: course?.title ?? code,
      creditHours: course?.creditHours ?? null,
      kind: course ? companionKind(course) ?? undefined : undefined,
    };
  }

  private checkedCompanions(catalogue: RulesCourse[], codes: string[], completed: string[]): RulesCourse[] {
    const unique = [...new Set(codes)];
    if (unique.length > BACHELOR_COMPANION_LIMIT) {
      throw new AdvisingRulesError("A bachelor student may take at most four courses with the project.", 422);
    }
    const completedSet = new Set(completed);
    const courses = unique.map((code) => {
      const course = catalogue.find((item) => item.code === code);
      if (!course) throw new AdvisingRulesError(`${code} is not in the course catalogue.`, 422);
      if (completedSet.has(code)) throw new AdvisingRulesError(`${code} is already completed.`, 422);
      if (!companionKind(course)) {
        throw new AdvisingRulesError(`${code} is neither a core course nor one of the allowed humanities.`, 422);
      }
      if (!prerequisitesMet(course, completedSet)) {
        throw new AdvisingRulesError(`${code} has unmet prerequisites.`, 422);
      }
      return course;
    });
    const cores = courses.filter((course) => companionKind(course) === "core");
    const humanities = courses.filter((course) => companionKind(course) === "humanity");
    if (cores.length > BACHELOR_CORE_LIMIT || humanities.length > BACHELOR_HUMANITY_LIMIT) {
      throw new AdvisingRulesError("Take at most two core courses and two humanities with the bachelor project.", 422);
    }
    return courses;
  }

  private assertEditor(actor: IUserDocument) {
    if (actor.role !== "advisor" && actor.role !== "coordinator") {
      throw new AdvisingRulesError("Only an Advisor or Coordinator can change this schedule.", 403);
    }
  }

  private canEditSchedule(actor: IUserDocument, schedule: RulesSchedule | null, term: RulesTerm | null): boolean {
    if (actor.role !== "advisor" && actor.role !== "coordinator") return false;
    if (term?.advisingDeadline && isDeadlinePassed(term.advisingDeadline)) return false;
    if (!schedule) return true;
    return EDITABLE_STATUSES.has(schedule.status);
  }

  private assertAdvisingOpen(term: RulesTerm) {
    if (term.advisingDeadline && isDeadlinePassed(term.advisingDeadline)) {
      throw new AdvisingRulesError("The advising deadline has passed for this term.", 409);
    }
  }

  private requireTerm(term: RulesTerm | null): RulesTerm {
    if (!term) throw new AdvisingRulesError("No academic term is available.", 422);
    return term;
  }

  private dropReleasedSlots(schedule: RulesSchedule, selectedCourses: StoredSelection[]) {
    const previous = new Set(
      schedule.selectedCourses
        .filter((course) => course.inclusion === "mandatory" || course.inclusion === "bachelorCompanion")
        .map((course) => course.courseCode)
    );
    const next = new Set(selectedCourses.map((course) => course.courseCode));
    return schedule.assignedSlots.filter((slot) => !previous.has(slot.courseCode) || next.has(slot.courseCode));
  }

  private async mutate(
    loaded: Awaited<ReturnType<AdvisingRulesService["load"]>>,
    term: RulesTerm,
    change: (schedule: RulesSchedule) => RulesSchedule
  ): Promise<AdvisingRulesView> {
    if (loaded.schedule && !EDITABLE_STATUSES.has(loaded.schedule.status)) {
      throw new AdvisingRulesError("This schedule is no longer an open draft.", 409);
    }
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const base = await this.rules.ensureDraft(
          { studentId: loaded.target.studentId ?? "", term },
          session
        );
        if (!EDITABLE_STATUSES.has(base.status)) {
          throw new AdvisingRulesError("This schedule is no longer an open draft.", 409);
        }
        const next = change(base);
        const keptSlotKeys = new Set(next.assignedSlots.map((slot) => `${slot.courseCode}:${slot.slotId}`));
        const releasedSlots = base.assignedSlots.filter(
          (slot) => !keptSlotKeys.has(`${slot.courseCode}:${slot.slotId}`)
        );
        if (releasedSlots.length > 0) {
          await this.rules.releaseSlots(term.id, releasedSlots, session);
        }
        const draftLoaded = { ...loaded, schedule: next };
        const validation = this.validationIssues(draftLoaded, next);
        const byCode = new Map(loaded.catalogue.map((course) => [course.code, course]));
        const hours = sumCreditHours(
          next.selectedCourses
            .map((course) => byCode.get(course.courseCode))
            .filter((course): course is RulesCourse => Boolean(course))
        );
        await this.rules.writeSchedule(
          next.id,
          {
            hasBachelorProject: next.hasBachelorProject,
            bachelorProjectSeason: next.bachelorProjectSeason,
            selectedCourses: next.selectedCourses,
            assignedSlots: next.assignedSlots.map((slot) => ({
              ...slot,
              extraHoursRequestId: slot.extraHoursRequestId ?? null,
            })),
            totalCreditHours: hours.hours,
            validationStatus: validation,
          },
          session
        );
      });
    } finally {
      await session.endSession();
    }
    return this.getRules(loaded.target.studentId ?? "", loaded.actor, term.id);
  }
}

export const advisingRulesService = new AdvisingRulesService();
