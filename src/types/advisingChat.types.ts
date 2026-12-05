import type { TermSeason } from "@/constants/academic";
import type { AccountStatus, UserRole } from "@/constants/users";

export const ADVISING_CHAT_MAX_LENGTH = 2000;
export const ADVISING_CHAT_PAGE_SIZE = 30;

export type ChatSenderRole = "advisingStudent" | "advisor";
export type ChatViewRole = ChatSenderRole | "coordinator";

export type ChatActor = {
  id: string;
  role: UserRole;
  accountStatus: AccountStatus;
  studentId?: string;
};

export type ChatAccount = ChatActor & {
  name: string;
  inAdvisingSystem?: boolean;
  advisorId?: string;
  assignments?: Array<{ advisorId: string; assignedAt: string; unassignedAt: string | null }>;
};

export type ChatTermOption = {
  id: string;
  academicYear: string;
  season: TermSeason;
  state: "current" | "past" | "upcoming";
};

export type ChatTermRecord = Omit<ChatTermOption, "state"> & { start: string; end: string };

export type ChatMessage = {
  id: string;
  senderName: string;
  senderRole: ChatSenderRole;
  isOwn: boolean;
  text: string;
  createdAt: string;
};

export type ChatThread = {
  role: ChatViewRole;
  terms: ChatTermOption[];
  termId: string | null;
  advisorName: string | null;
  writeState: "open" | "audit" | "noTerm" | "noAdvisor";
  assignmentToken: string | null;
  messages: ChatMessage[];
  olderCursor: string | null;
  hasNewer: boolean;
};

export type ChatScope = {
  studentUserId: string;
  termId: string;
  assignment?: ChatAssignment;
};

export type ChatAssignment = { advisorId: string; assignedAt: string | null };
export type ChatStoredMessage = Omit<ChatMessage, "isOwn"> & { senderId: string };
export type ChatPageInput = { termId?: string; before?: string; after?: string; limit: number };
export type ChatSendInput = { termId: string; text: string; assignmentToken: string };

export interface ChatStore {
  findAccount(id: string): Promise<ChatAccount | null>;
  findStudent(studentId: string): Promise<ChatAccount | null>;
  listTerms(): Promise<ChatTermRecord[]>;
  listMessages(scope: ChatScope, input: ChatPageInput): Promise<{
    messages: ChatStoredMessage[];
    olderCursor: string | null;
    hasNewer: boolean;
  } | null>;
  insertMessage(input: {
    studentUserId: string;
    termId: string;
    assignment: ChatAssignment;
    sender: ChatAccount & { role: ChatSenderRole };
    text: string;
  }): Promise<ChatStoredMessage | null>;
}

export interface ChatRepositoryPort {
  snapshot<T>(operation: (store: ChatStore) => Promise<T>): Promise<T>;
  preparePublication(): Promise<void>;
}
