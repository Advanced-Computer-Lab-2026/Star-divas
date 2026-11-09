/**
 * File overview: Requirement 116 business rules. Students connect a calendar
 * through OAuth and sync only their own processed schedule as weekly events.
 */
import { randomBytes } from "node:crypto";
import { CALENDAR_SYNC_ROLES } from "@/constants/calendar";
import {
  CalendarAccessError,
  CalendarAuthenticationError,
  CalendarConfigurationError,
  CalendarNotConnectedError,
  CalendarOAuthError,
  CalendarReconnectRequiredError,
  CalendarScheduleUnavailableError,
  CalendarTermChoiceError,
} from "@/services/calendar.errors";
import type {
  CalendarActor,
  CalendarConnectionRecord,
  CalendarProviderClient,
  CalendarRepository,
  CalendarStatusDTO,
  CalendarSyncResult,
  CalendarTokenCipher,
} from "@/types/calendar.types";
import { buildCalendarEvents } from "@/utils/calendarEvents.utils";
import { cairoDateString } from "@/utils/termDates";

type StudentActor = CalendarActor & { studentId: string };

export class CalendarSyncService {
  constructor(
    private readonly repository: CalendarRepository,
    private readonly client: CalendarProviderClient,
    private readonly cipher: CalendarTokenCipher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private requireStudent(actor: CalendarActor | null): StudentActor {
    if (!actor) throw new CalendarAuthenticationError("Sign in to connect your calendar.");
    const isStudent = (CALENDAR_SYNC_ROLES as readonly string[]).includes(actor.role);
    if (actor.accountStatus !== "active" || !isStudent || !actor.studentId) {
      throw new CalendarAccessError("Only students can sync their own schedule to a calendar.");
    }
    return actor as StudentActor;
  }

  private requireConfigured() {
    if (!this.client.isConfigured()) {
      throw new CalendarConfigurationError("Calendar sync isn't set up on this server yet.");
    }
  }

  async getStatus(actor: CalendarActor | null): Promise<CalendarStatusDTO> {
    const student = this.requireStudent(actor);
    const connection = await this.repository.findConnection(student.userId, this.client.provider);
    return {
      provider: this.client.provider,
      configured: this.client.isConfigured(),
      connected: Boolean(connection),
      lastSyncedAt: connection?.lastSyncedAt?.toISOString() ?? null,
      syncedEventCount: connection?.syncedEventIds.length ?? 0,
      syncedTermId: connection?.syncedTermId ?? null,
      syncedScheduleVersion: connection?.syncedScheduleVersion ?? null,
    };
  }

  /** Returns the provider consent URL and the state value the callback must echo. */
  beginConnect(actor: CalendarActor | null, redirectUri: string): { url: string; state: string } {
    this.requireStudent(actor);
    this.requireConfigured();
    const state = randomBytes(32).toString("base64url");
    return { url: this.client.buildAuthorizationUrl(state, redirectUri), state };
  }

  async completeConnect(actor: CalendarActor | null, code: string, redirectUri: string): Promise<void> {
    const student = this.requireStudent(actor);
    this.requireConfigured();
    const tokens = await this.client.exchangeCode(code, redirectUri);
    if (!tokens.grantedScopes.includes(this.client.requiredScope)) {
      await this.client.revokeToken(tokens.accessToken).catch(() => undefined);
      throw new CalendarOAuthError("Calendar access wasn't allowed. Connect again and tick the calendar permission.");
    }
    if (!tokens.refreshToken) {
      throw new CalendarOAuthError("Google didn't grant lasting access. Connect Google Calendar again.");
    }
    await this.repository.saveConnection(
      student.userId, this.client.provider, this.cipher.encrypt(tokens.refreshToken), this.now(),
    );
  }

  private async accessToken(connection: CalendarConnectionRecord): Promise<string> {
    let refreshToken: string;
    try {
      refreshToken = this.cipher.decrypt(connection.encryptedRefreshToken);
    } catch {
      throw new CalendarReconnectRequiredError("Your calendar connection needs to be renewed. Connect Google Calendar again.");
    }
    return this.client.refreshAccessToken(refreshToken);
  }

  /**
   * Replaces the events from the previous sync with fresh events built from the
   * processed schedule, so syncing again never duplicates classes.
   */
  async sync(actor: CalendarActor | null, termId: string | null): Promise<CalendarSyncResult> {
    const student = this.requireStudent(actor);
    this.requireConfigured();
    const { provider } = this.client;
    const connection = await this.repository.findConnection(student.userId, provider);
    if (!connection) throw new CalendarNotConnectedError("Connect Google Calendar before syncing.");

    const source = await this.repository.findSyncSource(student.studentId, termId, cairoDateString(this.now()));
    if ("kind" in source) throw new CalendarTermChoiceError(source.terms);
    const termLabel = `${source.term.season} ${source.term.academicYear}`;
    if (!source.schedule || source.schedule.status !== "processed") {
      throw new CalendarScheduleUnavailableError(
        `Only a processed schedule can be synced. Your ${termLabel} schedule isn't processed yet.`,
      );
    }
    const events = buildCalendarEvents(source);
    if (events.length === 0) {
      throw new CalendarScheduleUnavailableError(`Your ${termLabel} schedule has no classes inside the teaching period.`);
    }

    const accessToken = await this.accessToken(connection);
    for (const eventId of connection.syncedEventIds) {
      await this.client.deleteEvent(accessToken, eventId);
    }
    await this.repository.setSyncedEventIds(student.userId, provider, []);

    const created: string[] = [];
    try {
      for (const event of events) created.push(await this.client.createEvent(accessToken, event));
    } catch (error) {
      const leftover: string[] = [];
      for (const eventId of created) {
        await this.client.deleteEvent(accessToken, eventId).catch(() => leftover.push(eventId));
      }
      // Anything we could not roll back is removed by the next sync.
      await this.repository.setSyncedEventIds(student.userId, provider, leftover);
      throw error;
    }

    const syncedAt = this.now();
    await this.repository.recordSync(student.userId, provider, {
      eventIds: created, termId: source.term.id, scheduleVersion: source.schedule.version, syncedAt,
    });
    return {
      syncedEventCount: created.length,
      lastSyncedAt: syncedAt.toISOString(),
      termId: source.term.id,
      termLabel,
      scheduleVersion: source.schedule.version,
    };
  }

  /** Removes the synced events where possible, revokes access, and forgets the token. */
  async disconnect(actor: CalendarActor | null): Promise<{ removedEventCount: number }> {
    const student = this.requireStudent(actor);
    const { provider } = this.client;
    const connection = await this.repository.findConnection(student.userId, provider);
    if (!connection) return { removedEventCount: 0 };

    let removedEventCount = 0;
    try {
      const refreshToken = this.cipher.decrypt(connection.encryptedRefreshToken);
      const accessToken = await this.client.refreshAccessToken(refreshToken);
      for (const eventId of connection.syncedEventIds) {
        await this.client.deleteEvent(accessToken, eventId);
        removedEventCount += 1;
      }
      await this.client.revokeToken(refreshToken);
    } catch (error) {
      // Access may already be revoked in the Google account; still forget it here.
      console.warn("Calendar disconnect cleanup was incomplete:", error instanceof Error ? error.message : error);
    }
    await this.repository.deleteConnection(student.userId, provider);
    return { removedEventCount };
  }
}
