/**
 * File overview: Minimal Google OAuth 2.0 and Calendar v3 client for
 * requirement 116, using fetch instead of the large googleapis package.
 */
import "server-only";
import { GOOGLE_CALENDAR_SCOPE } from "@/constants";
import { CalendarOAuthError, CalendarProviderError, CalendarReconnectRequiredError } from "@/services/calendar.errors";
import type { CalendarEventInput, CalendarProviderClient, CalendarTokens } from "@/types/calendar.types";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TIMEOUT_MS = 10_000;

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  error?: string;
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    console.error("Google Calendar request failed:", error);
    throw new CalendarProviderError("We couldn't reach Google Calendar. Please try again.");
  }
}

export class GoogleCalendarClient implements CalendarProviderClient {
  readonly provider = "google" as const;
  readonly requiredScope = GOOGLE_CALENDAR_SCOPE;

  private get clientId() { return process.env.GOOGLE_CLIENT_ID?.trim() ?? ""; }
  private get clientSecret() { return process.env.GOOGLE_CLIENT_SECRET?.trim() ?? ""; }

  isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  buildAuthorizationUrl(state: string, redirectUri: string): string {
    const url = new URL(AUTH_URL);
    url.search = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: GOOGLE_CALENDAR_SCOPE,
      access_type: "offline",
      // Always ask, so Google returns a refresh token on every connection.
      prompt: "consent",
      state,
    }).toString();
    return url.toString();
  }

  private async tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
    const response = await send(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, ...params }),
    });
    const body = await response.json().catch(() => ({})) as TokenResponse;
    if (response.ok && body.access_token) return body;
    if (body.error === "invalid_grant") {
      throw params.grant_type === "refresh_token"
        ? new CalendarReconnectRequiredError("Your Google Calendar access has expired or was removed. Connect Google Calendar again.")
        : new CalendarOAuthError("Google sign-in expired before it finished. Connect Google Calendar again.");
    }
    console.error("Google token request failed:", response.status, body.error);
    throw new CalendarProviderError("Google Calendar refused the request. Please try again.");
  }

  async exchangeCode(code: string, redirectUri: string): Promise<CalendarTokens> {
    const body = await this.tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
    return {
      accessToken: body.access_token as string,
      refreshToken: body.refresh_token ?? null,
      grantedScopes: (body.scope ?? "").split(" ").filter(Boolean),
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<string> {
    const body = await this.tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
    return body.access_token as string;
  }

  async createEvent(accessToken: string, event: CalendarEventInput): Promise<string> {
    const response = await send(EVENTS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
    const body = await response.json().catch(() => ({})) as { id?: string };
    if (response.ok && body.id) return body.id;
    if (response.status === 401 || response.status === 403) {
      throw new CalendarReconnectRequiredError("Google Calendar no longer allows GUC Advising to add events. Connect Google Calendar again.");
    }
    console.error("Google Calendar event creation failed:", response.status);
    throw new CalendarProviderError("Google Calendar couldn't save your schedule. Please try again.");
  }

  /** An event the student already deleted (404/410) counts as removed. */
  async deleteEvent(accessToken: string, eventId: string): Promise<void> {
    const response = await send(`${EVENTS_URL}/${encodeURIComponent(eventId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (response.ok || response.status === 404 || response.status === 410) return;
    if (response.status === 401 || response.status === 403) {
      throw new CalendarReconnectRequiredError("Google Calendar no longer allows GUC Advising to update events. Connect Google Calendar again.");
    }
    console.error("Google Calendar event deletion failed:", response.status);
    throw new CalendarProviderError("Google Calendar couldn't remove your previous schedule. Please try again.");
  }

  async revokeToken(token: string): Promise<void> {
    await send(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
  }
}

export const googleCalendarClient = new GoogleCalendarClient();
