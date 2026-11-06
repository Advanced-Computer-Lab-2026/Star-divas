import type { RequestActor, RequestPage, RequestPerson, ScheduleRequestStore, SlotChangeDetail, SlotChangeQuery, SlotChangeRecord, SlotChangeSummary } from "@/types/scheduleRequest.types";
import { ScheduleRequestError } from "./scheduleRequest.errors";
import { clashes, completeSchedule, deadlineOpen, requestPerson, requireDeadline, requireValue, validateSlots } from "./scheduleRequestRules.service";

type Decision = { action: "withdraw" } | { action: "approve"; approvedSlotId: string; responseNote: string } | { action: "reject"; responseNote: string };
export class SlotChangeService {
  constructor(private readonly repository: ScheduleRequestStore, private readonly clock = () => new Date()) {}
  private async access(store: ScheduleRequestStore, actor: RequestActor, row: SlotChangeRecord) {
    const person = await requestPerson(store, actor, ["advisingStudent", "advisor", "coordinator"]);
    const student = requireValue(await store.person(row.studentId, true), "Request not found.");
    if (student.role !== "advisingStudent" || (person.role === "advisingStudent" && student.id !== person.id)
      || (person.role === "advisor" && student.assignedAdvisorId !== person.id)) {
      throw new ScheduleRequestError("Request not found.", 404);
    }
    return { person, student };
  }
  private async summary(store: ScheduleRequestStore, row: SlotChangeRecord): Promise<SlotChangeSummary> {
    const student = await store.person(row.studentId, true);
    const advisor = row.advisorId ? await store.person(row.advisorId) : null;
    return { ...row, studentName: student?.fullName ?? "Student unavailable", advisorName: advisor?.fullName ?? null };
  }
  async list(actor: RequestActor, query: SlotChangeQuery): Promise<RequestPage<SlotChangeSummary>> {
    const person = await requestPerson(this.repository, actor, ["advisingStudent", "advisor", "coordinator"]);
    if (person.role === "advisingStudent" && [query.search, query.advisorId, query.courseCode, query.startDate, query.endDate].some(Boolean)) {
      throw new ScheduleRequestError("Student history only supports term and status filters.", 400);
    }
    const records = await this.repository.slotChanges({ ...query,
      ...(person.role === "advisingStudent" ? { studentId: requireValue(person.studentId, "Student ID is missing.") } : {}),
      ...(person.role === "advisor" ? { assignedAdvisorId: person.id } : {}),
    });
    const items: SlotChangeSummary[] = [];
    for (const row of records.slice(0, 20)) items.push(await this.summary(this.repository, row));
    return { items, hasMore: records.length > 20, page: query.page };
  }
  async submit(actor: RequestActor, input: { term: string; courseCode: string; currentSlotId: string; preferenceNote: string }) {
    return this.repository.transaction(async store => {
      const student = await requestPerson(store, actor, ["advisingStudent"]);
      const term = requireValue(await store.term(input.term), "Term not found.");
      requireDeadline(term, "advisingDeadline", this.clock());
      const { schedule, offerings } = await completeSchedule(store, student, term, "readyForStudentReview");
      const current = schedule.assignedSlots.filter(slot => slot.slotId === input.currentSlotId && slot.courseCode === input.courseCode);
      if (current.length !== 1) throw new ScheduleRequestError("Select one of your assigned course meetings.");
      const offering = offerings.find(row => row.courseCode === current[0].courseCode)!;
      const existing = await store.slotChanges({ term: term.id, studentId: student.studentId, status: "pending", page: 1 });
      if (existing.some(row => row.currentSlotId === input.currentSlotId && row.courseCode === input.courseCode)) {
        throw new ScheduleRequestError("A pending request already exists for this meeting.");
      }
      const record: SlotChangeRecord = {
        id: store.newId(), studentId: student.studentId!, advisorId: student.assignedAdvisorId ?? null,
        term: term.id, academicYear: term.academicYear, season: term.season,
        courseOfferingId: offering.id, courseId: offering.courseId, courseCode: offering.courseCode,
        currentSlotId: current[0].slotId, componentType: current[0].type, preferenceNote: input.preferenceNote,
        status: "pending", approvedSlotId: null, responseNote: null, resolvedBy: null,
        submittedAt: this.clock().toISOString(), resolvedAt: null,
      };
      await store.lockTerm(term.id);
      await store.touchPerson(student);
      // Serialize against processing even though the student cannot edit the timetable.
      await store.saveSchedule(schedule, schedule.version);
      await store.insertSlotChange(record);
      return record;
    });
  }
  async detail(actor: RequestActor, id: string): Promise<SlotChangeDetail> {
    await requestPerson(this.repository, actor, ["advisingStudent", "advisor", "coordinator"]);
    const row = requireValue(await this.repository.slotChange(id), "Request not found.");
    const { person, student } = await this.access(this.repository, actor, row);
    const term = requireValue(await this.repository.term(row.term), "Term not found.");
    const schedule = await this.repository.schedule(student.studentId!, term.id);
    const assigned = schedule?.assignedSlots.find(slot => slot.courseCode === row.courseCode && slot.slotId === row.currentSlotId) ?? null;
    const offerings = await this.repository.offerings(term.id, [row.courseCode]);
    const offering = offerings.find(item => item.id === row.courseOfferingId);
    const canonical = offering?.slots.find(slot => slot.slotId === row.currentSlotId);
    const currentSlot = assigned ? { ...assigned, ...(canonical ? { remainingCapacity: canonical.remainingCapacity, maxCapacity: canonical.maxCapacity, groupNumber: canonical.groupNumber } : {}) } : null;
    const approved = offering?.slots.find(slot => slot.slotId === row.approvedSlotId);
    const meeting = (slot: typeof canonical) => slot ? { courseCode: row.courseCode, slotId: slot.slotId,
      type: slot.type, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room, groupNumber: slot.groupNumber } : null;
    const resolver = row.resolvedBy ? await this.repository.person(row.resolvedBy) : null;
    const alternatives = person.role === "advisingStudent" || !currentSlot ? [] : (offering?.slots ?? [])
      .filter(slot => slot.type === row.componentType && slot.slotId !== row.currentSlotId)
      .map(slot => ({ ...slot, clashes: clashes({ ...slot, courseCode: row.courseCode }, schedule!.assignedSlots.filter(other => !(other.slotId === row.currentSlotId && other.courseCode === row.courseCode))) }));
    return { request: await this.summary(this.repository, row), currentSlot, alternatives,
      requestedMeeting: meeting(canonical), approvedMeeting: meeting(approved), resolvedByName: resolver?.fullName ?? null,
      canResolve: person.role !== "advisingStudent" && row.status === "pending"
        && schedule?.status === "readyForStudentReview" && !!currentSlot && deadlineOpen(term, "advisingDeadline", this.clock()) };
  }
  async act(actor: RequestActor, id: string, decision: Decision) {
    return this.repository.transaction(async store => {
      await requestPerson(store, actor, ["advisingStudent", "advisor", "coordinator"]);
      const row = requireValue(await store.slotChange(id), "Request not found.");
      const { person, student } = await this.access(store, actor, row);
      if (row.status !== "pending") throw new ScheduleRequestError("Only a pending request can be changed.");
      if (decision.action === "withdraw") {
        if (person.role !== "advisingStudent") throw new ScheduleRequestError("Only the owning student can withdraw a request.", 403);
        await store.touchPerson(student);
        await store.updateSlotChange({ ...row, status: "withdrawn", resolvedAt: this.clock().toISOString() });
        return { id, status: "withdrawn" };
      }
      if (person.role === "advisingStudent") throw new ScheduleRequestError("Only an assigned Advisor or Coordinator can decide a request.", 403);
      if (decision.action === "approve") {
        if (student.accountStatus !== "active") throw new ScheduleRequestError("This student's account is inactive.");
        const term = requireValue(await store.term(row.term), "Term not found.");
        requireDeadline(term, "advisingDeadline", this.clock());
        const { schedule, offerings } = await completeSchedule(store, student, term, "readyForStudentReview");
        const offering = offerings.find(item => item.id === row.courseOfferingId && item.courseId === row.courseId && item.courseCode === row.courseCode);
        const index = schedule.assignedSlots.findIndex(slot => slot.slotId === row.currentSlotId && slot.courseCode === row.courseCode && slot.type === row.componentType);
        const replacement = offering?.slots.filter(slot => slot.slotId === decision.approvedSlotId && slot.type === row.componentType);
        if (index < 0 || !offering || replacement?.length !== 1 || decision.approvedSlotId === row.currentSlotId) throw new ScheduleRequestError("The current or replacement slot is no longer eligible.");
        for (const slot of offering.slots.filter(slot => slot.slotId === row.currentSlotId || slot.slotId === decision.approvedSlotId)) {
          if (![slot.maxCapacity, slot.assignedCount, slot.remainingCapacity].every(Number.isInteger)
            || slot.assignedCount < 0 || slot.assignedCount > slot.maxCapacity || slot.remainingCapacity !== slot.maxCapacity - slot.assignedCount) {
            throw new ScheduleRequestError("The slot capacity data is inconsistent.");
          }
        }
        if (replacement[0].remainingCapacity <= 0) throw new ScheduleRequestError("The replacement slot has no seats left.");
        const old = schedule.assignedSlots[index];
        schedule.assignedSlots[index] = { courseCode: row.courseCode, slotId: replacement[0].slotId, type: replacement[0].type,
          day: replacement[0].day, startTime: replacement[0].startTime, endTime: replacement[0].endTime, room: replacement[0].room,
          ...(old.extraHoursRequestId ? { extraHoursRequestId: old.extraHoursRequestId } : {}),
        };
        validateSlots(schedule.assignedSlots, offerings, term);
        await store.lockTerm(term.id);
        await store.moveSeat(offering.id, row.currentSlotId, decision.approvedSlotId);
        await store.saveSchedule(schedule, schedule.version);
      }
      await this.lockDecisionPeople(store, person, student);
      await store.updateSlotChange({ ...row, status: decision.action === "approve" ? "approved" : "rejected",
        approvedSlotId: decision.action === "approve" ? decision.approvedSlotId : null,
        responseNote: decision.responseNote, resolvedBy: person.id, resolvedAt: this.clock().toISOString() });
      return { id, status: decision.action === "approve" ? "approved" : "rejected" };
    });
  }
  private async lockDecisionPeople(store: ScheduleRequestStore, person: RequestPerson, student: RequestPerson) {
    await store.touchPerson(student);
    await store.touchPerson(person);
  }
}
