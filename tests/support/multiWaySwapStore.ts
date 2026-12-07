import type { MultiWayProposal, MultiWaySwapStore } from "../../src/types/multiWaySwap.types";
import type { ScheduleRequestStore } from "../../src/types/scheduleRequest.types";
import { MemoryRequestStore, requestFixture } from "./scheduleRequestStore";

export class MemoryMultiWayStore extends MemoryRequestStore implements MultiWaySwapStore {
  proposalRows: MultiWayProposal[] = [];
  notices: string[] = [];
  async swapTerms(studentId: string) {
    return this.terms.filter(term => this.schedules.some(schedule => schedule.studentId === studentId
      && schedule.term === term.id && schedule.studentType === "normalStudent" && schedule.status === "processed"));
  }
  override async transaction<T>(work: (store: ScheduleRequestStore) => Promise<T>): Promise<T> {
    return this.multiTransaction(work);
  }
  async multiTransaction<T>(work: (store: MultiWaySwapStore) => Promise<T>): Promise<T> {
    const snapshot = structuredClone({ proposalRows: this.proposalRows, notices: this.notices });
    try { return await super.transaction(() => work(this)); }
    catch (error) { Object.assign(this, snapshot); throw error; }
  }
  async proposals(term: string) { return structuredClone(this.proposalRows.filter(row => row.term === term)); }
  async proposal(id: string) { return structuredClone(this.proposalRows.find(row => row.id === id) ?? null); }
  async ownProposals(studentId: string, term: string | undefined, page: number) {
    return structuredClone(this.proposalRows.filter(row => (!term || row.term === term)
      && row.participants.some(p => p.studentId === studentId)).slice((page - 1) * 20, page * 20 + 1));
  }
  async insertProposal(record: MultiWayProposal) {
    if (this.proposalRows.some(row => row.cycleKey === record.cycleKey)) throw new Error("Duplicate cycle");
    this.proposalRows.push(structuredClone(record));
    this.notices.push(...record.participants.map(p => `${p.studentId}:${record.id}:pending`));
  }
  async saveProposal(record: MultiWayProposal, expectedVersion: number) {
    const index = this.proposalRows.findIndex(row => row.id === record.id && row.version === expectedVersion && row.status === "pending");
    if (index < 0) throw new Error("Proposal conflict");
    this.proposalRows[index] = { ...structuredClone(record), version: expectedVersion + 1 };
    if (record.status !== "pending") this.notices.push(...record.participants.map(p => `${p.studentId}:${record.id}:${record.status}`));
  }
}
export function multiWayFixture() {
  const fixture = requestFixture();
  const store = Object.assign(new MemoryMultiWayStore(), fixture.store);
  return { ...fixture, store };
}
