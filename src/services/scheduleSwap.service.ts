import type { OpenSwap, RequestActor, RequestPage, RequestTerm, ScheduleRequestStore, SwapHistory, SwapRecord } from "@/types/scheduleRequest.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import { haveSameCourseCodeSet } from "@/utils/schedule.utils";
import { ScheduleRequestError } from "./scheduleRequest.errors";
import { completeSchedule, courseCodes, deadlineOpen, requestPerson, requireDeadline, requireValue, validateSlots } from "./scheduleRequestRules.service";

export class ScheduleSwapService {
  constructor(private readonly repository: ScheduleRequestStore, private readonly clock = () => new Date(),
    private readonly onSwapChanged?: (store: ScheduleRequestStore, term: string) => Promise<void>) {}
  private effective(record: SwapRecord, term: RequestTerm): SwapRecord {
    return record.status === "open" && !deadlineOpen(term, "swapDeadline", this.clock()) ? { ...record, status: "expired" } : record;
  }
  private matches(record: SwapRecord, schedule: ScheduleRecord) {
    return record.requesterScheduleId === schedule.id && record.term === schedule.term
      && record.currentGroup === schedule.studyGroup
      && haveSameCourseCodeSet(record.registeredCourseCodes, courseCodes(schedule));
  }
  async submit(actor: RequestActor, input: { term: string; desiredGroups: number[] }) {
    return this.repository.transaction(async store => {
      const student = await requestPerson(store, actor, ["normalStudent"]);
      const term = requireValue(await store.term(input.term), "Term not found.");
      requireDeadline(term, "swapDeadline", this.clock());
      const { schedule, offerings } = await completeSchedule(store, student, term, "processed");
      if (!schedule.studyGroup) throw new ScheduleRequestError("A current standard group is required.");
      const templates = await store.templates(term.id);
      for (const group of input.desiredGroups) {
        const candidates = templates.filter(template => template.studyGroup === group
          && haveSameCourseCodeSet(template.slots.map(slot => slot.courseCode), courseCodes(schedule)));
        if (group === schedule.studyGroup || candidates.length !== 1) throw new ScheduleRequestError("Choose eligible destination groups from your schedule preview.");
        const template = candidates[0];
        if (template.academicYear !== term.academicYear || (template.season && template.season !== term.season)) throw new ScheduleRequestError("The destination group has inconsistent term information.");
        validateSlots(template.slots, offerings, term);
      }
      if ((await store.swaps(term.id, student.studentId)).some(record => record.requesterStudentId === student.studentId && record.status === "open")) {
        throw new ScheduleRequestError("You already have an open swap request for this term.");
      }
      const record: SwapRecord = {
        id: store.newId(), requesterStudentId: student.studentId!, requesterScheduleId: schedule.id,
        term: term.id, academicYear: term.academicYear, season: term.season, currentGroup: schedule.studyGroup,
        desiredGroups: input.desiredGroups, registeredCourseCodes: courseCodes(schedule), status: "open",
        matchedWithStudentId: null, matchedScheduleId: null, matchedGroup: null, completedAt: null, submittedAt: this.clock().toISOString(),
      };
      await store.lockTerm(term.id);
      await store.touchPerson(student);
      await store.insertSwap(record);
      await this.onSwapChanged?.(store, term.id);
      return record;
    });
  }
  async list(actor: RequestActor, query: { term: string; page: number; view: "own" | "open" }): Promise<RequestPage<SwapHistory | OpenSwap>> {
    const student = await requestPerson(this.repository, actor, ["normalStudent"]);
    const term = requireValue(await this.repository.term(query.term), "Term not found.");
    const items: Array<SwapHistory | OpenSwap> = [];
    if (query.view === "own") {
      // Matching students see the same retained group/status history without the other participant's identity.
      for (const record of await this.repository.swaps(term.id, student.studentId)) {
        const effective = this.effective(record, term);
        items.push({ id: record.id, currentGroup: record.currentGroup, desiredGroups: record.desiredGroups,
          status: effective.status, matchedGroup: record.matchedGroup ?? null, submittedAt: record.submittedAt,
          completedAt: record.completedAt, isRequester: record.requesterStudentId === student.studentId });
      }
    } else if (deadlineOpen(term, "swapDeadline", this.clock())) {
      const { schedule } = await completeSchedule(this.repository, student, term, "processed");
      for (const record of await this.repository.swaps(term.id, undefined, schedule.studyGroup ?? undefined)) {
        if (record.requesterStudentId === student.studentId || !record.desiredGroups.includes(schedule.studyGroup!)
          || !haveSameCourseCodeSet(record.registeredCourseCodes, courseCodes(schedule))) continue;
        const requester = await this.repository.person(record.requesterStudentId, true);
        if (!requester || requester.role !== "normalStudent" || requester.accountStatus !== "active") continue;
        try {
          const other = await completeSchedule(this.repository, requester, term, "processed");
          if (!this.matches(record, other.schedule)) continue;
          items.push({ id: record.id, currentGroup: record.currentGroup, desiredGroups: record.desiredGroups,
            slots: other.schedule.assignedSlots.map(slot => ({ courseCode: slot.courseCode, slotId: slot.slotId,
              type: slot.type, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room })) });
        } catch (error) { if (!(error instanceof ScheduleRequestError)) throw error; }
      }
    }
    return { items: items.slice((query.page - 1) * 20, query.page * 20), hasMore: items.length > query.page * 20, page: query.page };
  }
  async act(actor: RequestActor, id: string, action: "complete" | "withdraw") {
    return this.repository.transaction(async store => {
      const student = await requestPerson(store, actor, ["normalStudent"]);
      const record = requireValue(await store.swap(id), "Swap request not found.");
      const term = requireValue(await store.term(record.term), "Term not found.");
      requireDeadline(term, "swapDeadline", this.clock());
      if (record.status !== "open") throw new ScheduleRequestError("Only an open swap request can be changed.");
      if (action === "withdraw") {
        if (record.requesterStudentId !== student.studentId) throw new ScheduleRequestError("You can withdraw only your own request.", 403);
        await store.lockTerm(term.id);
        await store.touchPerson(student);
        await store.updateSwap({ ...record, status: "withdrawn" }, "open");
        await this.onSwapChanged?.(store, term.id);
        return { id, status: "withdrawn" };
      }
      if (record.requesterStudentId === student.studentId) throw new ScheduleRequestError("You cannot complete your own request.", 403);
      const requester = requireValue(await store.person(record.requesterStudentId, true), "The requester is unavailable.");
      if (requester.role !== "normalStudent" || requester.accountStatus !== "active") throw new ScheduleRequestError("This request is no longer eligible.");
      const first = await completeSchedule(store, requester, term, "processed");
      const second = await completeSchedule(store, student, term, "processed");
      if (!this.matches(record, first.schedule) || !record.desiredGroups.includes(second.schedule.studyGroup!)
        || !haveSameCourseCodeSet(courseCodes(first.schedule), courseCodes(second.schedule))) throw new ScheduleRequestError("This request is no longer eligible.");
      await store.lockTerm(term.id);
      await store.lockOfferings([...first.offerings, ...second.offerings].map(offering => offering.id));
      // The exchange has zero net seat movement for every slot, including shared meetings.
      await store.saveSchedule({ ...first.schedule, studyGroup: second.schedule.studyGroup, assignedSlots: second.schedule.assignedSlots }, first.schedule.version);
      await store.saveSchedule({ ...second.schedule, studyGroup: first.schedule.studyGroup, assignedSlots: first.schedule.assignedSlots }, second.schedule.version);
      await store.touchPerson(requester, second.schedule.studyGroup!);
      await store.touchPerson(student, first.schedule.studyGroup!);
      for (const own of await store.swaps(term.id, student.studentId)) {
        if (own.status === "open" && own.requesterStudentId === student.studentId) await store.updateSwap({ ...own, status: "withdrawn" }, "open");
      }
      await store.updateSwap({ ...record, status: "completed", matchedWithStudentId: student.studentId!,
        matchedScheduleId: second.schedule.id, matchedGroup: second.schedule.studyGroup, completedAt: this.clock().toISOString() }, "open");
      await this.onSwapChanged?.(store, term.id);
      return { id, status: "completed" };
    });
  }
}
