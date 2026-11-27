import type { z } from "zod";
import type { HistoryRecord, HistoryActor } from "./extraHoursHistory.types";
import type { studentPaymentsQuerySchema } from "@/validators/studentPayments.validator";
export type StudentPaymentsActor = HistoryActor;
export type StudentPaymentsQuery = z.infer<typeof studentPaymentsQuerySchema>;
export interface StudentPaymentsPage { items: HistoryRecord[]; nextCursor: string | null }
export interface StudentPaymentsRepositoryPort {
  account(id: string): Promise<{ id: string; role: string; accountStatus: string; studentId?: string } | null>;
  records(studentId: string, query: StudentPaymentsQuery): Promise<unknown[]>;
}
