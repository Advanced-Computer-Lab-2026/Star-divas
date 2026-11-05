import type { ScheduleRecord, ScheduleTemplateRecord } from "../../src/types/schedule.types";
import type { RequestOffering, RequestPerson, RequestTerm, ScheduleRequestStore, SlotChangeFilter, SlotChangeRecord, SwapRecord } from "../../src/types/scheduleRequest.types";

/** Transaction rollback simulation for domain tests; real MongoDB is covered separately. */
export class MemoryRequestStore implements ScheduleRequestStore {
  people: RequestPerson[] = [];
  terms: RequestTerm[] = [];
  schedules: ScheduleRecord[] = [];
  groups: ScheduleTemplateRecord[] = [];
  offered: RequestOffering[] = [];
  swapRows: SwapRecord[] = [];
  slotRows: SlotChangeRecord[] = [];
  private sequence = 100;
  async transaction<T>(work: (store: ScheduleRequestStore) => Promise<T>): Promise<T> {
    const copy = structuredClone({ people: this.people, schedules: this.schedules, swapRows: this.swapRows, slotRows: this.slotRows, offered: this.offered });
    try { return await work(this); } catch (error) { Object.assign(this, copy); throw error; }
  }
  newId() { return (++this.sequence).toString(16).padStart(24, "0"); }
  async person(id: string, student = false) { return this.people.find(person => (student ? person.studentId : person.id) === id) ?? null; }
  async term(id: string) { return this.terms.find(term => term.id === id) ?? null; }
  async schedule(studentId: string, term: string) { return structuredClone(this.schedules.find(row => row.studentId === studentId && row.term === term) ?? null); }
  async templates() { return this.groups; }
  async offerings(term: string, codes: string[]) { return this.offered.filter(row => row.term === term && codes.includes(row.courseCode) && row.isPublished); }
  async courses(codes: string[]) { return codes.map(code => ({ code, title: code, creditHours: 3 })); }
  async swaps(term: string, student?: string, group?: number) {
    return this.swapRows.filter(row => row.term === term && (student ? row.requesterStudentId === student || row.matchedWithStudentId === student : row.status === "open" && (!group || row.desiredGroups.includes(group))));
  }
  async swap(id: string) { return structuredClone(this.swapRows.find(row => row.id === id) ?? null); }
  async insertSwap(row: SwapRecord) { this.swapRows.push(row); }
  async updateSwap(row: SwapRecord, status: SwapRecord["status"]) {
    const index = this.swapRows.findIndex(item => item.id === row.id && item.status === status);
    if (index < 0) throw new Error("Conflict"); this.swapRows[index] = row;
  }
  async saveSchedule(row: ScheduleRecord, version: number) {
    const index = this.schedules.findIndex(item => item.id === row.id && item.version === version);
    if (index < 0) throw new Error("Conflict"); this.schedules[index] = { ...structuredClone(row), version: version + 1 };
  }
  async touchPerson(person: RequestPerson, group?: number) { void person; void group; }
  async lockTerm() {}
  async lockOfferings() {}
  async slotChanges(query: SlotChangeFilter) {
    return this.slotRows.filter(row => (!query.term || row.term === query.term) && (!query.studentId || row.studentId === query.studentId)
      && (!query.status || row.status === query.status) && (!query.advisorId || row.advisorId === query.advisorId)
      && (!query.assignedAdvisorId || this.people.some(person => person.studentId === row.studentId && person.assignedAdvisorId === query.assignedAdvisorId)))
      .slice((query.page - 1) * 20, query.page * 20 + 1);
  }
  async slotChange(id: string) { return structuredClone(this.slotRows.find(row => row.id === id) ?? null); }
  async insertSlotChange(row: SlotChangeRecord) { this.slotRows.push(row); }
  async updateSlotChange(row: SlotChangeRecord) { this.slotRows[this.slotRows.findIndex(item => item.id === row.id)] = row; }
  async moveSeat(id: string, oldId: string, newId: string) {
    const slots = this.offered.find(offering => offering.id === id)!.slots;
    slots.find(slot => slot.slotId === oldId)!.assignedCount--;
    slots.find(slot => slot.slotId === oldId)!.remainingCapacity++;
    slots.find(slot => slot.slotId === newId)!.assignedCount++;
    slots.find(slot => slot.slotId === newId)!.remainingCapacity--;
  }
}
export function requestFixture() {
  const store = new MemoryRequestStore();
  const term: RequestTerm = { id: "670000000000000000000001", academicYear: "2026/2027", season: "Winter", swapDeadline: "2026-11-05", advisingDeadline: "2026-11-05" };
  store.terms = [term];
  store.people = [1, 2, 3].map(index => ({ id: `67000000000000000000001${index}`, studentId: `99-9000${index}`, fullName: `Test Student ${index}`,
    email: `test${index}@student.guc.edu.eg`, role: "normalStudent", accountStatus: "active" }));
  const slots = [1, 2, 3].map(index => ({ courseCode: "CSEN 901", slotId: `L${index}`, type: "lecture" as const, day: "Saturday" as const,
    startTime: `${index + 8}:00`.padStart(5, "0"), endTime: `${index + 9}:00`.padStart(5, "0"), room: "H1" }));
  store.offered = [{ id: "670000000000000000000090", courseId: "670000000000000000000091", courseCode: "CSEN 901", term: term.id,
    academicYear: term.academicYear, season: term.season, isPublished: true, slots: slots.map((slot, index) => ({ ...slot, groupNumber: index + 1, maxCapacity: 1, assignedCount: 1, remainingCapacity: 0 })) }];
  store.schedules = store.people.map((person, index) => ({ id: `67000000000000000000002${index}`, studentId: person.studentId!, term: term.id,
    academicYear: term.academicYear, season: term.season, studentType: "normalStudent", studyGroup: index + 1, status: "processed", version: 1,
    totalCreditHours: 3, validationStatus: { isValid: true, issues: [] }, assignedSlots: [slots[index]] }));
  store.groups = slots.map((slot, index) => ({ id: `67000000000000000000003${index}`, academicYear: term.academicYear, term: term.id,
    season: term.season, faculty: "MET", major: "CS", semester: 7, studyGroup: index + 1, isPublished: true, slots: [slot] }));
  const actor = (index: number) => ({ userId: store.people[index].id, role: store.people[index].role, accountStatus: "active" as const, studentId: store.people[index].studentId });
  return { store, term, actor, now: new Date("2026-11-05T20:00:00Z") };
}
