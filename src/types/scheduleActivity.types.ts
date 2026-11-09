/**
 * File overview: Contracts for requirements 123–126, the automatically
 * recorded schedule processing and reopening history.
 */
import type { ScheduleHistoryAction } from "@/constants/scheduleActivity";
import type { UserRole } from "@/constants/users";
import type { ScheduleStatus } from "@/constants/workflows";

export interface ScheduleActivityActor {
  userId: string;
  role: UserRole;
  accountStatus: string;
}

export interface ScheduleActivityStaff {
  id: string | null;
  fullName: string;
  email: string;
  role: UserRole | string;
}

/** Written inside the schedule transaction that processes or reopens a schedule. */
export interface ScheduleActivityRecordInput {
  studentId: string;
  scheduleId: string;
  termId: string;
  action: ScheduleHistoryAction;
  scheduleVersion: number;
  previousStatus: ScheduleStatus;
  newStatus: ScheduleStatus;
  staff: ScheduleActivityStaff | null;
  reopeningReason?: string | null;
  occurredAt: Date;
}

export interface ScheduleActivityEntryDTO {
  id: string;
  studentId: string;
  action: ScheduleHistoryAction;
  /** Null only for older reopen entries recorded before version tracking. */
  scheduleVersion: number | null;
  staff: ScheduleActivityStaff | null;
  occurredAt: string;
  reopeningReason: string | null;
}

export interface ScheduleActivityQuery {
  studentId?: string;
  action?: ScheduleHistoryAction;
  /** YYYY-MM-DD university dates, inclusive. */
  fromDate?: string;
  toDate?: string;
  search?: string;
  page: number;
}

export interface ScheduleActivityPage {
  entries: ScheduleActivityEntryDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ScheduleActivityExportFormat = "csv" | "pdf";

export interface ScheduleActivityExportFile {
  filename: string;
  contentType: string;
  body: string | Uint8Array;
}

export interface ScheduleActivityRepository {
  list(query: Omit<ScheduleActivityQuery, "page">, skip: number, limit: number): Promise<{
    entries: ScheduleActivityEntryDTO[];
    total: number;
  }>;
}
