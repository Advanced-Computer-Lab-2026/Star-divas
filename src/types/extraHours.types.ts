import type { Types } from "mongoose";
import type { ExtraHoursDecision, SettlementOption, SettlementStatus, TermSeason } from "@/constants";

export interface ExtraHoursCourse {
  courseId: Types.ObjectId | string;
  code: string;
  creditHours: number;
  isRepeat: boolean;
  pricePerHour: number;
  subtotal: number;
}

export interface ExtraHoursEligibilityChecks {
  probation: boolean;
  graduatingWithinOneYear: boolean;
  standardAllowance: number;
  selectedHours: number;
  maximumTotalHours: number;
  requestedHoursWithinLimit: boolean;
}

export interface ExtraHoursRequestRecord {
  _id: Types.ObjectId | string;
  studentId: string;
  advisorId: Types.ObjectId | string;
  academicYear: string;
  term: Types.ObjectId | string;
  season: TermSeason;
  requestedHours: number;
  courses: ExtraHoursCourse[];
  totalCost: number;
  eligibilityChecks: ExtraHoursEligibilityChecks;
  coordinatorDecision: ExtraHoursDecision;
  coordinatorNote: string | null;
  settlementOption: SettlementOption | null;
  settlementStatus: SettlementStatus | null;
  financialRecordId: Types.ObjectId | string | null;
  resolvedBy: Types.ObjectId | string | null;
  submittedAt: Date;
  resolvedAt: Date | null;
  withdrawnBy: Types.ObjectId | string | null;
  withdrawnAt: Date | null;
  reversalReason?: string | null;
  reversedBy?: Types.ObjectId | string | null;
  reversedAt?: Date | null;
}

export interface ExtraHoursRequestListItem extends Omit<ExtraHoursRequestRecord, "eligibilityChecks"> {
  /** Older requests may have no recorded historical eligibility snapshot. */
  eligibilityChecks: ExtraHoursEligibilityChecks | null;
  studentName: string;
  advisorName: string;
  advisorEmail: string;
  coordinatorName: string | null;
  canWithdraw?: boolean;
}

export interface ExtraHoursRequestListResponse {
  items: ExtraHoursRequestListItem[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ExtraHoursRequestQuery {
  page: number;
  pageSize: number;
  studentId?: string;
  advisorId?: string;
  advisorSearch?: string;
  termId?: string;
  decision?: ExtraHoursDecision;
  settlementOption?: SettlementOption | "none";
  settlementStatus?: SettlementStatus | "none";
}
