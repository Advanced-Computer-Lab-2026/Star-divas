import type { TimetableDay, UserRole } from "@/constants";

export interface FreeHourSlot {
  day: TimetableDay;
  /** HH:MM, 24-hour. */
  start: string;
  end: string;
}

/** The editable part of a profile. Staff-only fields are null for students. */
export interface ProfileCardDetails {
  bio: string;
  photo: string | null;
  roomNumber: string | null;
  freeHours: FreeHourSlot[] | null;
}

export interface OwnProfileCard extends ProfileCardDetails {
  role: UserRole;
  canSetOfficeDetails: boolean;
  updatedAt: string | null;
}

export interface UpdateProfileCardInput {
  bio?: string;
  photo?: string | null;
  roomNumber?: string | null;
  freeHours?: FreeHourSlot[];
}

/** What an advising student sees about their assigned advisor. */
export type AdvisorProfileCard =
  | { state: "none" }
  | { state: "available"; fullName: string; email: string; bio: string; photo: string | null; roomNumber: string | null; freeHours: FreeHourSlot[] };

export interface ProfileCardRecord {
  bio: string;
  photo: string | null;
  roomNumber: string | null;
  freeHours: FreeHourSlot[];
  updatedAt: Date | null;
}

export interface ProfileCardActor {
  userId: string;
  role: UserRole;
  accountStatus: string;
  assignedAdvisorId: string | null;
}
