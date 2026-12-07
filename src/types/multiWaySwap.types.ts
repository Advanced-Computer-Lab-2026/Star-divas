import type { MultiWaySwapStatus } from "@/constants/multiWaySwap";
import type { RequestTerm, ScheduleRequestStore } from "./scheduleRequest.types";

export interface MultiWayParticipant {
  studentId: string;
  requestId: string;
  scheduleId: string;
  scheduleVersion: number;
  fromGroup: number;
  toGroup: number;
}
export interface MultiWayProposal {
  id: string;
  term: string;
  cycleKey: string;
  participants: MultiWayParticipant[];
  confirmations: string[];
  status: MultiWaySwapStatus;
  version: number;
  createdAt: string;
  completedAt: string | null;
}
/** No counterpart student, account, request or schedule identifiers leave the service. */
export interface MultiWayProposalView {
  id: string;
  term: string;
  groups: Array<{ fromGroup: number; toGroup: number }>;
  fromGroup: number;
  toGroup: number;
  confirmed: boolean;
  confirmationCount: number;
  status: MultiWaySwapStatus;
  deadline: string;
  createdAt: string;
  completedAt: string | null;
}
export interface MultiWaySwapStore extends ScheduleRequestStore {
  swapTerms(studentId: string): Promise<RequestTerm[]>;
  multiTransaction<T>(work: (store: MultiWaySwapStore) => Promise<T>): Promise<T>;
  proposals(term: string): Promise<MultiWayProposal[]>;
  ownProposals(studentId: string, term: string | undefined, page: number): Promise<MultiWayProposal[]>;
  proposal(id: string): Promise<MultiWayProposal | null>;
  insertProposal(record: MultiWayProposal): Promise<void>;
  saveProposal(record: MultiWayProposal, expectedVersion: number): Promise<void>;
}
