/**
 * File overview: Contracts for requirement 116, syncing a student's processed
 * schedule to a third-party calendar through OAuth.
 */
import type { CalendarProvider } from "@/constants/calendar";
import type { UserRole } from "@/constants/users";
import type { IScheduleSlot } from "@/types/slot.types";

export interface CalendarActor {
  userId: string;
  role: UserRole;
  accountStatus: string;
  studentId: string | null;
}

/** Stored connection. Holds an encrypted OAuth refresh token, never a password. */
export interface CalendarConnectionRecord {
  userId: string;
  provider: CalendarProvider;
  encryptedRefreshToken: string;
  syncedEventIds: string[];
  syncedTermId: string | null;
  syncedScheduleVersion: number | null;
  lastSyncedAt: Date | null;
  connectedAt: Date;
}

export interface CalendarStatusDTO {
  provider: CalendarProvider;
  configured: boolean;
  connected: boolean;
  lastSyncedAt: string | null;
  syncedEventCount: number;
  syncedTermId: string | null;
  syncedScheduleVersion: number | null;
}

export interface CalendarSyncTerm {
  id: string;
  academicYear: string;
  season: string;
  /** YYYY-MM-DD university calendar dates. */
  teachingStart: string;
  teachingEnd: string;
}

/** Everything needed to turn one processed schedule into calendar events. */
export interface CalendarSyncSource {
  term: CalendarSyncTerm;
  schedule: { status: string; version: number; slots: IScheduleSlot[] } | null;
  courseTitles: Map<string, string>;
  instructors: Map<string, string[]>;
}

/** Provider-neutral event shape; matches the Google Calendar event resource. */
export interface CalendarEventInput {
  summary: string;
  location: string;
  description: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  recurrence: string[];
  extendedProperties: { private: Record<string, string> };
}

export interface CalendarSyncResult {
  syncedEventCount: number;
  lastSyncedAt: string;
  termId: string;
  termLabel: string;
  scheduleVersion: number;
}

export interface CalendarRepository {
  findConnection(userId: string, provider: CalendarProvider): Promise<CalendarConnectionRecord | null>;
  saveConnection(userId: string, provider: CalendarProvider, encryptedRefreshToken: string, connectedAt: Date): Promise<void>;
  recordSync(userId: string, provider: CalendarProvider, sync: {
    eventIds: string[]; termId: string; scheduleVersion: number; syncedAt: Date;
  }): Promise<void>;
  /** Remembers which events still exist in the calendar after a partial failure. */
  setSyncedEventIds(userId: string, provider: CalendarProvider, eventIds: string[]): Promise<void>;
  deleteConnection(userId: string, provider: CalendarProvider): Promise<void>;
  /** Resolves the selected term, or the single current term when none is given. */
  findSyncSource(studentId: string, termId: string | null, universityDate: string): Promise<CalendarSyncSource | CalendarTermChoice>;
}

/** Returned instead of a source when the current term is missing or ambiguous. */
export interface CalendarTermChoice {
  kind: "termChoice";
  terms: Array<{ id: string; label: string }>;
}

export interface CalendarTokens {
  accessToken: string;
  refreshToken: string | null;
  grantedScopes: string[];
}

export interface CalendarProviderClient {
  readonly provider: CalendarProvider;
  /** OAuth scope the student must grant for sync to work. */
  readonly requiredScope: string;
  isConfigured(): boolean;
  buildAuthorizationUrl(state: string, redirectUri: string): string;
  exchangeCode(code: string, redirectUri: string): Promise<CalendarTokens>;
  refreshAccessToken(refreshToken: string): Promise<string>;
  createEvent(accessToken: string, event: CalendarEventInput): Promise<string>;
  deleteEvent(accessToken: string, eventId: string): Promise<void>;
  revokeToken(token: string): Promise<void>;
}

export interface CalendarTokenCipher {
  encrypt(plainText: string): string;
  decrypt(cipherText: string): string;
}
