import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { CALENDAR_OAUTH_STATE_COOKIE, GOOGLE_CALENDAR_SCOPE } from "@/constants";
import { createCalendarHandlers } from "@/lib/calendarApi";
import { createCalendarTokenCipher } from "@/lib/calendarTokenCipher";
import {
  CalendarAccessError,
  CalendarAuthenticationError,
  CalendarConfigurationError,
  CalendarNotConnectedError,
  CalendarOAuthError,
  CalendarProviderError,
  CalendarScheduleUnavailableError,
  CalendarTermChoiceError,
} from "@/services/calendar.errors";
import { CalendarSyncService } from "@/services/calendar.service";
import type {
  CalendarActor,
  CalendarConnectionRecord,
  CalendarEventInput,
  CalendarProviderClient,
  CalendarRepository,
  CalendarSyncSource,
  CalendarTermChoice,
  CalendarTokens,
} from "@/types/calendar.types";
import { buildCalendarEvents, firstDateOnOrAfter, universityEndOfDayUntil } from "@/utils/calendarEvents.utils";

const student: CalendarActor = { userId: "000000000000000000000001", role: "advisingStudent", accountStatus: "active", studentId: "64-12345" };
const termId = "000000000000000000000aaa";

function source(changes: Partial<CalendarSyncSource> = {}): CalendarSyncSource {
  return {
    term: { id: termId, academicYear: "2026/2027", season: "Winter", teachingStart: "2026-09-19", teachingEnd: "2026-12-31" },
    schedule: {
      status: "processed",
      version: 3,
      slots: [
        { courseCode: "CSEN 701", slotId: "L1", type: "lecture", day: "Sunday", startTime: "08:15", endTime: "09:45", room: "H13" },
        { courseCode: "CSEN 701", slotId: "T4", type: "tutorial", day: "Tuesday", startTime: "10:00", endTime: "11:30", room: "C7.301" },
        { courseCode: "DMET 901", slotId: "B2", type: "lab", day: "Saturday", startTime: "11:45", endTime: "13:15", room: "D4.101" },
      ],
    },
    courseTitles: new Map([["CSEN 701", "Embedded Systems"], ["DMET 901", "Computer Vision"]]),
    instructors: new Map([["CSEN 701", ["Dr. Amr Talaat", " "]]]),
    ...changes,
  };
}

class MemoryRepository implements CalendarRepository {
  connection: CalendarConnectionRecord | null = null;
  syncSource: CalendarSyncSource | CalendarTermChoice = source();
  requestedTerm: string | null | undefined;

  async findConnection() { return this.connection ? { ...this.connection, syncedEventIds: [...this.connection.syncedEventIds] } : null; }
  async saveConnection(userId: string, provider: "google", encryptedRefreshToken: string, connectedAt: Date) {
    this.connection = {
      userId, provider, encryptedRefreshToken, connectedAt,
      syncedEventIds: this.connection?.syncedEventIds ?? [], syncedTermId: null, syncedScheduleVersion: null, lastSyncedAt: null,
    };
  }
  async recordSync(_userId: string, _provider: "google", sync: { eventIds: string[]; termId: string; scheduleVersion: number; syncedAt: Date }) {
    Object.assign(this.connection!, {
      syncedEventIds: sync.eventIds, syncedTermId: sync.termId, syncedScheduleVersion: sync.scheduleVersion, lastSyncedAt: sync.syncedAt,
    });
  }
  async setSyncedEventIds(_userId: string, _provider: "google", eventIds: string[]) { this.connection!.syncedEventIds = eventIds; }
  async deleteConnection() { this.connection = null; }
  async findSyncSource(_studentId: string, requestedTerm: string | null) {
    this.requestedTerm = requestedTerm;
    return this.syncSource;
  }
}

class FakeClient implements CalendarProviderClient {
  readonly provider = "google" as const;
  readonly requiredScope = GOOGLE_CALENDAR_SCOPE;
  configured = true;
  tokens: CalendarTokens = { accessToken: "access-1", refreshToken: "refresh-1", grantedScopes: [GOOGLE_CALENDAR_SCOPE] };
  created: CalendarEventInput[] = [];
  deleted: string[] = [];
  revoked: string[] = [];
  failCreateAt = -1;
  failRefresh = false;
  private nextId = 1;

  isConfigured() { return this.configured; }
  buildAuthorizationUrl(state: string, redirectUri: string) {
    return `https://accounts.google.com/o/oauth2/v2/auth?state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`;
  }
  async exchangeCode() { return this.tokens; }
  async refreshAccessToken(refreshToken: string) {
    if (this.failRefresh) throw new CalendarProviderError("unreachable");
    assert.equal(refreshToken, "refresh-1");
    return "access-2";
  }
  async createEvent(_token: string, event: CalendarEventInput) {
    if (this.created.length === this.failCreateAt) throw new CalendarProviderError("Google Calendar couldn't save your schedule.");
    this.created.push(event);
    return `event-${this.nextId++}`;
  }
  async deleteEvent(_token: string, eventId: string) { this.deleted.push(eventId); }
  async revokeToken(token: string) { this.revoked.push(token); }
}

const cipher = createCalendarTokenCipher(() => "calendar-unit-test-secret");
const fixedNow = () => new Date("2026-10-05T10:00:00.000Z");

function setup() {
  const repository = new MemoryRepository();
  const client = new FakeClient();
  const service = new CalendarSyncService(repository, client, cipher, fixedNow);
  return { repository, client, service };
}

async function connected() {
  const context = setup();
  await context.service.completeConnect(student, "code", "http://localhost:3000/api/calendar/google/callback");
  return context;
}

test("events repeat weekly through the teaching period in Cairo time", () => {
  assert.equal(firstDateOnOrAfter("2026-09-19", "Saturday"), "2026-09-19");
  assert.equal(firstDateOnOrAfter("2026-09-19", "Sunday"), "2026-09-20");
  assert.equal(firstDateOnOrAfter("2026-09-19", "Thursday"), "2026-09-24");
  // Winter is UTC+2; Egyptian summer time is UTC+3.
  assert.equal(universityEndOfDayUntil("2026-12-31"), "20261231T215959Z");
  assert.equal(universityEndOfDayUntil("2026-07-15"), "20260715T205959Z");

  const events = buildCalendarEvents(source());
  assert.deepEqual(events.map((event) => event.summary), [
    "DMET 901 Computer Vision · Lab",
    "CSEN 701 Embedded Systems · Lecture",
    "CSEN 701 Embedded Systems · Tutorial",
  ]);
  const lecture = events[1];
  assert.deepEqual(lecture.start, { dateTime: "2026-09-20T08:15:00", timeZone: "Africa/Cairo" });
  assert.deepEqual(lecture.end, { dateTime: "2026-09-20T09:45:00", timeZone: "Africa/Cairo" });
  assert.deepEqual(lecture.recurrence, ["RRULE:FREQ=WEEKLY;UNTIL=20261231T215959Z"]);
  assert.equal(lecture.location, "H13");
  assert.match(lecture.description, /Instructor: Dr\. Amr Talaat\n/);
  assert.match(lecture.description, /Time: Sunday 08:15–09:45 \(Cairo time\)/);
  assert.doesNotMatch(events[0].description, /Instructor/, "instructor appears only when available");
});

test("event building skips duplicates, untitled courses fall back to the code, and late weekdays are dropped", () => {
  const base = source();
  const events = buildCalendarEvents(source({
    term: { ...base.term, teachingStart: "2026-09-19", teachingEnd: "2026-09-21" },
    schedule: { ...base.schedule!, slots: [...base.schedule!.slots, base.schedule!.slots[0]] },
    courseTitles: new Map(),
  }));
  assert.deepEqual(events.map((event) => event.summary), ["DMET 901 · Lab", "CSEN 701 · Lecture"]);
  assert.deepEqual(buildCalendarEvents(source({ schedule: null })), []);
});

test("refresh tokens are encrypted at rest and tampering is rejected", () => {
  const sealed = cipher.encrypt("refresh-1");
  assert.ok(!sealed.includes("refresh-1"));
  assert.notEqual(sealed, cipher.encrypt("refresh-1"), "each encryption uses a fresh IV");
  assert.equal(cipher.decrypt(sealed), "refresh-1");
  const parts = sealed.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => cipher.decrypt(parts.join(".")));
  assert.throws(() => createCalendarTokenCipher(() => "another-secret").decrypt(sealed));
});

test("only signed-in active students may use calendar sync", async () => {
  const { service } = setup();
  await assert.rejects(service.getStatus(null), CalendarAuthenticationError);
  for (const role of ["advisor", "coordinator", "administrator"] as const) {
    await assert.rejects(service.getStatus({ ...student, role }), CalendarAccessError);
  }
  await assert.rejects(service.getStatus({ ...student, accountStatus: "inactive" }), CalendarAccessError);
  assert.equal((await service.getStatus({ ...student, role: "normalStudent" })).connected, false);
});

test("connecting needs a configured client, the calendar scope and a refresh token", async () => {
  const { service, client, repository } = setup();
  const redirect = "http://localhost:3000/api/calendar/google/callback";
  const started = service.beginConnect(student, redirect);
  assert.ok(started.state.length >= 40);
  assert.ok(started.url.includes(started.state));

  client.tokens = { accessToken: "access-x", refreshToken: "refresh-x", grantedScopes: ["openid"] };
  await assert.rejects(service.completeConnect(student, "code", redirect), CalendarOAuthError);
  assert.deepEqual(client.revoked, ["access-x"]);

  client.tokens = { accessToken: "access-y", refreshToken: null, grantedScopes: [GOOGLE_CALENDAR_SCOPE] };
  await assert.rejects(service.completeConnect(student, "code", redirect), CalendarOAuthError);
  assert.equal(repository.connection, null);

  client.configured = false;
  assert.throws(() => service.beginConnect(student, redirect), CalendarConfigurationError);
});

test("a successful connection stores only the encrypted refresh token", async () => {
  const { repository, service } = await connected();
  assert.ok(repository.connection);
  assert.notEqual(repository.connection.encryptedRefreshToken, "refresh-1");
  assert.equal(cipher.decrypt(repository.connection.encryptedRefreshToken), "refresh-1");
  assert.equal((await service.getStatus(student)).connected, true);
});

test("sync refuses when not connected, the schedule isn't processed, or the term is ambiguous", async () => {
  const fresh = setup();
  await assert.rejects(fresh.service.sync(student, null), CalendarNotConnectedError);

  const { repository, service } = await connected();
  repository.syncSource = source({ schedule: { ...source().schedule!, status: "readyForStudentReview" } });
  await assert.rejects(service.sync(student, null), CalendarScheduleUnavailableError);
  repository.syncSource = source({ schedule: null });
  await assert.rejects(service.sync(student, null), CalendarScheduleUnavailableError);
  repository.syncSource = { kind: "termChoice", terms: [{ id: "a", label: "Winter 2026/2027" }, { id: "b", label: "Spring 2027" }] };
  await assert.rejects(service.sync(student, null), (error: unknown) => (
    error instanceof CalendarTermChoiceError && error.terms.length === 2
  ));
});

test("sync replaces the previous events instead of duplicating them", async () => {
  const { repository, client, service } = await connected();
  const first = await service.sync(student, termId);
  assert.equal(repository.requestedTerm, termId);
  assert.equal(first.syncedEventCount, 3);
  assert.equal(first.termLabel, "Winter 2026/2027");
  assert.deepEqual(repository.connection?.syncedEventIds, ["event-1", "event-2", "event-3"]);
  assert.equal(repository.connection?.syncedScheduleVersion, 3);

  const second = await service.sync(student, termId);
  assert.deepEqual(client.deleted, ["event-1", "event-2", "event-3"]);
  assert.equal(second.syncedEventCount, 3);
  assert.deepEqual(repository.connection?.syncedEventIds, ["event-4", "event-5", "event-6"]);
});

test("a failed sync rolls back the events it created", async () => {
  const { repository, client, service } = await connected();
  client.failCreateAt = 2;
  await assert.rejects(service.sync(student, termId), CalendarProviderError);
  assert.deepEqual(client.deleted, ["event-1", "event-2"]);
  assert.deepEqual(repository.connection?.syncedEventIds, []);
  assert.equal(repository.connection?.lastSyncedAt, null);
});

test("disconnect removes synced events, revokes access and forgets the token even if Google fails", async () => {
  const { repository, client, service } = await connected();
  await service.sync(student, termId);
  assert.deepEqual(await service.disconnect(student), { removedEventCount: 3 });
  assert.deepEqual(client.revoked, ["refresh-1"]);
  assert.equal(repository.connection, null);

  const other = await connected();
  other.client.failRefresh = true;
  const originalWarn = console.warn;
  console.warn = () => undefined;
  try {
    assert.deepEqual(await other.service.disconnect(student), { removedEventCount: 0 });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(other.repository.connection, null);
});

test("HTTP: OAuth redirects check state, and mutations require the same origin", async () => {
  const { service } = setup();
  const handlers = createCalendarHandlers(async () => student, service);

  const connect = await handlers.connect(new NextRequest("http://localhost:3000/api/calendar/google/connect"));
  assert.equal(connect.status, 307);
  assert.match(connect.headers.get("location") ?? "", /^https:\/\/accounts\.google\.com\//);
  const stateCookie = connect.cookies.get(CALENDAR_OAUTH_STATE_COOKIE);
  assert.ok(stateCookie?.value);
  assert.equal(stateCookie.httpOnly, true);

  const forged = await handlers.callback(new NextRequest(
    "http://localhost:3000/api/calendar/google/callback?code=abc&state=wrong",
    { headers: { cookie: `${CALENDAR_OAUTH_STATE_COOKIE}=${stateCookie.value}` } },
  ));
  assert.equal(new URL(forged.headers.get("location")!).searchParams.get("calendar"), "invalid_state");

  const callback = await handlers.callback(new NextRequest(
    `http://localhost:3000/api/calendar/google/callback?code=abc&state=${stateCookie.value}`,
    { headers: { cookie: `${CALENDAR_OAUTH_STATE_COOKIE}=${stateCookie.value}` } },
  ));
  const landing = new URL(callback.headers.get("location")!);
  assert.equal(landing.pathname, "/student/schedule");
  assert.equal(landing.searchParams.get("calendar"), "connected");

  const crossSite = await handlers.sync(new Request("http://localhost:3000/api/calendar/google/sync", {
    method: "POST", headers: { origin: "https://evil.example", host: "localhost:3000" }, body: "{}",
  }));
  assert.equal(crossSite.status, 403);

  const synced = await handlers.sync(new Request("http://localhost:3000/api/calendar/google/sync", {
    method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" }, body: JSON.stringify({ termId }),
  }));
  assert.equal(synced.status, 200);
  assert.equal((await synced.json()).data.syncedEventCount, 3);

  const badTerm = await handlers.sync(new Request("http://localhost:3000/api/calendar/google/sync", {
    method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" }, body: JSON.stringify({ termId: "x" }),
  }));
  assert.equal(badTerm.status, 400);

  const signedOut = createCalendarHandlers(async () => null, service);
  assert.equal((await signedOut.status(new Request("http://localhost:3000/api/calendar/google"))).status, 401);
});
