import type { z } from "zod";
import type { extraHoursHistoryQuerySchema, extraHoursHistoryRequestSchema, extraHoursHistoryRecordSchema, extraHoursHistoryRecordsQuerySchema } from "@/validators/extraHoursHistory.validator";
import type { ExtraHoursActor } from "./studentExtraHours.types";
export type HistoryActor = ExtraHoursActor;
export type HistoryQuery = z.infer<typeof extraHoursHistoryQuerySchema>;
export type HistoryRecordsQuery = z.infer<typeof extraHoursHistoryRecordsQuerySchema>;
export type HistoryRequest = z.infer<typeof extraHoursHistoryRequestSchema>;
export type HistoryRecord = z.infer<typeof extraHoursHistoryRecordSchema>;
export interface HistoryPage { items: HistoryRequest[]; nextCursor: string | null }
export interface HistoryEvent { key: string; at: string; title: string; detail: string | null }
export interface HistoryDetail { timeline: HistoryEvent[]; timelineHasMore: boolean; request: HistoryRequest; records: HistoryRecord[]; nextCursor: string | null }
export interface HistoryAccount { id: string; role: string; accountStatus: string; studentId?: string; inAdvisingSystem?: boolean }
export interface ExtraHoursHistoryRepositoryPort {
  account(id: string): Promise<HistoryAccount | null>;
  student(studentId: string): Promise<{ role: string; assignedAdvisorId?: string | null } | null>;
  list(studentId: string, query: HistoryQuery): Promise<unknown[]>;
  request(studentId: string | undefined, id: string): Promise<unknown | null>;
  timeline(studentId: string, id: string, page: number): Promise<unknown[]>;
  records(studentId: string, id: string, query: HistoryRecordsQuery): Promise<unknown[]>;
}
