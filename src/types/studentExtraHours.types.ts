import type { AccountStatus, SettlementOption, SettlementStatus, UserRole } from "@/constants";

export interface ExtraHoursActor { userId: string; role: UserRole; accountStatus: AccountStatus }
export interface ApprovedExtraHours {
  id: string;
  academicYear: string;
  season: string | null;
  requestedHours: number;
  courses: Array<{ code: string; creditHours: number; isRepeat: boolean; pricePerHour: number; subtotal: number }>;
  totalCost: number;
  coordinatorNote: string | null;
  resolvedAt: string | null;
  submittedAt: string;
  settlementOption: SettlementOption | null;
  settlementStatus: SettlementStatus;
}
export interface ExtraHoursCursor { version: 1; userId: string; studentId: string; submittedAt: string; id: string }
export interface ExtraHoursQuery { limit: number; cursor?: ExtraHoursCursor }
export interface ApprovedExtraHoursPage { items: ApprovedExtraHours[]; nextCursor: string | null }
export interface StudentExtraHoursRepositoryPort {
  account(id: string): Promise<{ id: string; role: UserRole; accountStatus: AccountStatus; studentId?: string } | null>;
  approved(studentId: string, query: ExtraHoursQuery): Promise<unknown[]>;
}
