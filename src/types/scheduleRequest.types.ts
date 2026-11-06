import type { SlotChangeRequestStatus, SwapRequestStatus, TermSeason, UserRole } from "@/constants";
import type { ScheduleCourse, ScheduleRecord, ScheduleTemplateRecord, ScheduleViewer } from "./schedule.types";
import type { IOfferingSlot, IScheduleSlot } from "./slot.types";

export type RequestActor = ScheduleViewer;
export interface RequestPerson {
  id: string; studentId?: string; fullName: string; email: string;
  role: UserRole; accountStatus: string; inAdvisingSystem?: boolean;
  assignedAdvisorId?: string | null;
}
export interface RequestTerm {
  id: string; academicYear: string; season: TermSeason;
  swapDeadline: string; advisingDeadline: string;
}
export interface RequestOffering {
  id: string; courseId: string; courseCode: string; term: string;
  academicYear: string; season: TermSeason; isPublished: boolean; slots: IOfferingSlot[];
}
export interface SwapRecord {
  id: string; requesterStudentId: string; requesterScheduleId: string;
  academicYear: string; term: string; season: TermSeason; currentGroup: number;
  desiredGroups: number[]; registeredCourseCodes: string[]; status: SwapRequestStatus;
  matchedWithStudentId: string | null; matchedScheduleId: string | null;
  matchedGroup: number | null;
  completedAt: string | null; submittedAt: string;
}
/** Deliberately omits every student/account/schedule identifier. */
export interface OpenSwap {
  id: string; currentGroup: number; desiredGroups: number[]; slots: IScheduleSlot[];
}
export type SwapHistory = Pick<SwapRecord, "id" | "currentGroup" | "desiredGroups" | "status" | "matchedGroup" | "submittedAt" | "completedAt"> & { isRequester: boolean };
export interface SlotChangeRecord {
  id: string; studentId: string; advisorId: string | null; academicYear: string;
  term: string; season: TermSeason; courseOfferingId: string; courseId: string;
  courseCode: string; componentType: IScheduleSlot["type"]; currentSlotId: string;
  preferenceNote: string; status: SlotChangeRequestStatus; approvedSlotId: string | null;
  responseNote: string | null; resolvedBy: string | null; submittedAt: string; resolvedAt: string | null;
}
export interface RequestPage<T> { items: T[]; hasMore: boolean; page: number }
export interface SlotChangeQuery {
  term?: string; page: number; search?: string; status?: SlotChangeRequestStatus;
  advisorId?: string; courseCode?: string; startDate?: string; endDate?: string;
}
export interface SlotChangeSummary extends SlotChangeRecord {
  studentName: string; advisorName: string | null;
}
export interface SlotChangeDetail {
  request: SlotChangeSummary; currentSlot: (IScheduleSlot & { remainingCapacity?: number; maxCapacity?: number; groupNumber?: number }) | null;
  alternatives: Array<IOfferingSlot & { clashes: IScheduleSlot[] }>;
  canResolve: boolean;
  requestedMeeting?: IScheduleSlot & { groupNumber?: number } | null;
  approvedMeeting?: IScheduleSlot & { groupNumber?: number } | null;
  resolvedByName?: string | null;
}
export interface SlotChangeFilter extends SlotChangeQuery { studentId?: string; assignedAdvisorId?: string }
/** Every method in a transaction uses the same database session. */
export interface ScheduleRequestStore {
  transaction<T>(work: (store: ScheduleRequestStore) => Promise<T>): Promise<T>;
  newId(): string;
  person(id: string, byStudentId?: boolean): Promise<RequestPerson | null>;
  term(id: string): Promise<RequestTerm | null>;
  schedule(studentId: string, term: string): Promise<ScheduleRecord | null>;
  templates(term: string): Promise<ScheduleTemplateRecord[]>;
  offerings(term: string, codes: string[]): Promise<RequestOffering[]>;
  courses(codes: string[]): Promise<ScheduleCourse[]>;
  swaps(term: string, studentId?: string, desiredGroup?: number): Promise<SwapRecord[]>;
  swap(id: string): Promise<SwapRecord | null>;
  insertSwap(record: SwapRecord): Promise<void>;
  updateSwap(record: SwapRecord, expectedStatus: SwapRequestStatus): Promise<void>;
  saveSchedule(record: ScheduleRecord, expectedVersion: number): Promise<void>;
  touchPerson(person: RequestPerson, studyGroup?: number): Promise<void>;
  lockTerm(id: string): Promise<void>;
  lockOfferings(ids: string[]): Promise<void>;
  slotChanges(query: SlotChangeFilter): Promise<SlotChangeRecord[]>;
  slotChange(id: string): Promise<SlotChangeRecord | null>;
  insertSlotChange(record: SlotChangeRecord): Promise<void>;
  updateSlotChange(record: SlotChangeRecord): Promise<void>;
  moveSeat(offeringId: string, oldSlotId: string, newSlotId: string): Promise<void>;
}
