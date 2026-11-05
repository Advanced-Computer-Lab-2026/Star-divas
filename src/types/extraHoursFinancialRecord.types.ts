import type {
  AccountStatus,
  FinancialRecordStatus,
  FinancialRecordType,
  SettlementOption,
  UserRole,
} from "@/constants";

export interface ExtraHoursFinancialRecordActor {
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

export interface ExtraHoursFinancialRecordCursor {
  version: 1;
  userId: string;
  search: string | null;
  filters: ExtraHoursFinancialRecordCursorFilters;
  createdAt: string;
  id: string;
}

export interface ExtraHoursFinancialRecordFilters {
  fromDate?: string;
  toDate?: string;
  settlementOption?: SettlementOption;
  status?: FinancialRecordStatus;
}

export interface ExtraHoursFinancialRecordCursorFilters {
  fromDate: string | null;
  toDate: string | null;
  settlementOption: SettlementOption | null;
  status: FinancialRecordStatus | null;
}

export interface ExtraHoursFinancialRecordQuery {
  limit: number;
  search?: string;
  fromDate?: string;
  toDate?: string;
  settlementOption?: SettlementOption;
  status?: FinancialRecordStatus;
  cursor?: ExtraHoursFinancialRecordCursor;
}

export type ExtraHoursFinancialRecordExportQuery = Omit<
  ExtraHoursFinancialRecordQuery,
  "limit" | "cursor"
>;

export interface ExtraHoursFinancialRecord {
  id: string;
  student: { studentId: string; fullName: string };
  request: { id: string; requestedHours: number };
  amount: number;
  currency: "EGP";
  settlementOption: SettlementOption;
  referenceNumber: string;
  installmentPeriod: string | null;
  recordType: FinancialRecordType;
  status: FinancialRecordStatus;
  reversalReason: string | null;
  reversedBy: string | null;
  reversedAt: string | null;
  createdAt: string;
}

export interface ExtraHoursFinancialRecordPage {
  items: ExtraHoursFinancialRecord[];
  nextCursor: string | null;
}

export interface ExtraHoursFinancialRecordProjection {
  id: string;
  studentId: string;
  studentName: string | null;
  extraHoursRequestId: string;
  requestStudentId: string | null;
  requestedHours: number | null;
  amount: number;
  currency: string;
  settlementOption: string;
  referenceNumber: string;
  installmentPeriod: string | null;
  recordType: string;
  status: string;
  reversalReason: string | null;
  reversedBy: string | null;
  reversedAt: Date | null;
  createdAt: Date;
}

export interface ExtraHoursFinancialRecordReadRepository {
  findAccount(userId: string): Promise<{
    id: string;
    role: UserRole;
    accountStatus: AccountStatus;
  } | null>;
  findRecords(query: ExtraHoursFinancialRecordQuery): Promise<ExtraHoursFinancialRecordProjection[]>;
}
