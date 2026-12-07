import type { MultiWayProposal, MultiWayProposalView, MultiWaySwapStore } from "@/types/multiWaySwap.types";
import type { RequestActor, RequestTerm, SwapRecord } from "@/types/scheduleRequest.types";
import { findThreeWayCycles, multiWayCycleKey } from "@/utils/multiWaySwap.utils";
import { haveSameCourseCodeSet } from "@/utils/schedule.utils";
import { ScheduleRequestError } from "./scheduleRequest.errors";
import { completeSchedule, courseCodes, deadlineOpen, requestPerson, requireValue } from "./scheduleRequestRules.service";

export class MultiWaySwapService {
  constructor(private readonly repository: MultiWaySwapStore, private readonly clock = () => new Date()) {}

  async terms(actor: RequestActor) {
    const student = await requestPerson(this.repository, actor, ["normalStudent"]);
    return (await this.repository.swapTerms(student.studentId!)).map(term => ({ id: term.id,
      academicYear: term.academicYear, season: term.season, swapDeadline: term.swapDeadline,
      isOpen: deadlineOpen(term, "swapDeadline", this.clock()) }));
  }

  private async eligibleRequest(store: MultiWaySwapStore, record: SwapRecord, term: RequestTerm) {
    const student = requireValue(await store.person(record.requesterStudentId, true), "Participant unavailable.");
    if (student.role !== "normalStudent" || student.accountStatus !== "active" || record.status !== "open") {
      throw new ScheduleRequestError("This request is no longer eligible.");
    }
    const result = await completeSchedule(store, student, term, "processed");
    if (result.schedule.id !== record.requesterScheduleId || result.schedule.studyGroup !== record.currentGroup
      || record.term !== term.id || record.academicYear !== term.academicYear || record.season !== term.season
      || !haveSameCourseCodeSet(record.registeredCourseCodes, courseCodes(result.schedule))) {
      throw new ScheduleRequestError("This request is no longer eligible.");
    }
    return { ...result, student, request: record };
  }

  private async validate(store: MultiWaySwapStore, proposal: MultiWayProposal, term: RequestTerm) {
    if (!deadlineOpen(term, "swapDeadline", this.clock())) return null;
    try {
      if (proposal.participants.length !== 3 || new Set(proposal.participants.map(p => p.studentId)).size !== 3
        || new Set(proposal.participants.map(p => p.fromGroup)).size !== 3) return null;
      const result: Array<Awaited<ReturnType<MultiWaySwapService["eligibleRequest"]>>> = [];
      for (const participant of proposal.participants) {
        const record = requireValue(await store.swap(participant.requestId), "Swap request unavailable.");
        if (record.requesterStudentId !== participant.studentId || !record.desiredGroups.includes(participant.toGroup)) return null;
        const entry = await this.eligibleRequest(store, record, term);
        if (entry.schedule.id !== participant.scheduleId || entry.schedule.version !== participant.scheduleVersion
          || entry.schedule.studyGroup !== participant.fromGroup) return null;
        result.push(entry);
      }
      if (proposal.participants.some((p, index) => p.toGroup !== proposal.participants[(index + 1) % 3].fromGroup)
        || result.some(entry => !haveSameCourseCodeSet(courseCodes(result[0].schedule), courseCodes(entry.schedule)))) return null;
      return result;
    } catch (error) {
      if (error instanceof ScheduleRequestError) return null;
      throw error;
    }
  }

  /** Invoked inside the existing swap mutation's transaction, including its notifications. */
  async reconcile(store: MultiWaySwapStore, termId: string) {
    const term = requireValue(await store.term(termId), "Term not found.");
    await store.lockTerm(termId);
    const proposals = await store.proposals(termId);
    for (const proposal of proposals) {
      if (proposal.status === "pending" && !await this.validate(store, proposal, term)) {
        await store.saveProposal({ ...proposal, status: "expired" }, proposal.version);
      }
    }
    if (!deadlineOpen(term, "swapDeadline", this.clock())) return;
    const eligible: SwapRecord[] = [];
    const snapshots = new Map<string, Awaited<ReturnType<MultiWaySwapService["eligibleRequest"]>>>();
    for (const record of await store.swaps(termId)) {
      try {
        snapshots.set(record.id, await this.eligibleRequest(store, record, term));
        eligible.push(record);
      } catch (error) { if (!(error instanceof ScheduleRequestError)) throw error; }
    }
    const existing = new Set(proposals.map(proposal => proposal.cycleKey));
    for (const cycle of findThreeWayCycles(eligible)) {
      const cycleKey = multiWayCycleKey(cycle);
      if (existing.has(cycleKey)) continue;
      await store.insertProposal({
        id: store.newId(), term: termId, cycleKey, status: "pending", version: 1,
        confirmations: [], createdAt: this.clock().toISOString(), completedAt: null,
        participants: cycle.map((request, index) => ({
          studentId: request.requesterStudentId, requestId: request.id,
          scheduleId: request.requesterScheduleId, scheduleVersion: snapshots.get(request.id)!.schedule.version,
          fromGroup: request.currentGroup, toGroup: cycle[(index + 1) % 3].currentGroup,
        })),
      });
      existing.add(cycleKey);
    }
  }

  private view(proposal: MultiWayProposal, studentId: string, term: RequestTerm): MultiWayProposalView {
    const own = proposal.participants.find(participant => participant.studentId === studentId)!;
    return { id: proposal.id, term: proposal.term, status: proposal.status,
      groups: proposal.participants.map(p => ({ fromGroup: p.fromGroup, toGroup: p.toGroup })),
      fromGroup: own.fromGroup, toGroup: own.toGroup, confirmed: proposal.confirmations.includes(studentId),
      confirmationCount: proposal.confirmations.length, deadline: term.swapDeadline,
      createdAt: proposal.createdAt, completedAt: proposal.completedAt };
  }
  async list(actor: RequestActor, query: { term?: string; page: number }) {
    const student = await requestPerson(this.repository, actor, ["normalStudent"]);
    const rows = await this.repository.ownProposals(student.studentId!, query.term, query.page);
    const items = [];
    for (const proposal of rows.slice(0, 20)) {
      const term = requireValue(await this.repository.term(proposal.term), "Term not found.");
      const status = proposal.status === "pending" && !await this.validate(this.repository, proposal, term) ? "expired" : proposal.status;
      items.push(this.view({ ...proposal, status }, student.studentId!, term));
    }
    return { items, page: query.page, hasMore: rows.length > 20 };
  }
  /** Explicit catch-up for requests created before this feature was installed. */
  async match(actor: RequestActor, term: string) {
    await this.repository.multiTransaction(async store => {
      await requestPerson(store, actor, ["normalStudent"]);
      await this.reconcile(store, term);
    });
    return this.list(actor, { term, page: 1 });
  }
  async respond(actor: RequestActor, id: string, action: "confirm" | "decline") {
    return this.repository.multiTransaction(async store => {
      const student = await requestPerson(store, actor, ["normalStudent"]);
      const proposal = requireValue(await store.proposal(id), "Proposal not found.");
      if (!proposal.participants.some(p => p.studentId === student.studentId)) throw new ScheduleRequestError("Proposal not found.", 404);
      const term = requireValue(await store.term(proposal.term), "Term not found.");
      await store.lockTerm(term.id);
      if (proposal.status !== "pending") return this.view(proposal, student.studentId!, term);
      const eligible = await this.validate(store, proposal, term);
      if (!eligible) {
        await store.saveProposal({ ...proposal, status: "expired" }, proposal.version);
        return this.view({ ...proposal, status: "expired" }, student.studentId!, term);
      }
      await store.touchPerson(student);
      const updated = { ...proposal, confirmations: [...new Set([...proposal.confirmations, student.studentId!])],
        status: action === "decline" ? "declined" as const : "pending" as const };
      if (action === "decline") updated.confirmations = proposal.confirmations;
      if (action === "confirm" && updated.confirmations.length === 3) {
        await store.lockOfferings(eligible.flatMap(entry => entry.offerings.map(offering => offering.id)));
        for (const [index, entry] of eligible.entries()) {
          const destination = eligible[(index + 1) % 3];
          await store.saveSchedule({ ...entry.schedule, studyGroup: destination.schedule.studyGroup,
            assignedSlots: destination.schedule.assignedSlots }, entry.schedule.version);
          await store.touchPerson(entry.student, destination.schedule.studyGroup!);
          // Each requester retains their own destination history. Counterpart identity stays private.
          await store.updateSwap({ ...entry.request, status: "completed", matchedGroup: destination.schedule.studyGroup,
            matchedScheduleId: destination.schedule.id, completedAt: this.clock().toISOString() }, "open");
        }
        const completed = { ...updated, status: "completed" as const, completedAt: this.clock().toISOString() };
        await store.saveProposal(completed, proposal.version);
        await this.reconcile(store, term.id);
        return this.view(completed, student.studentId!, term);
      }
      await store.saveProposal(updated, proposal.version);
      return this.view(updated, student.studentId!, term);
    });
  }
}
