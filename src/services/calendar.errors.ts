/** Requirement 116 calendar sync errors; the HTTP layer maps each to a status. */

export class CalendarAuthenticationError extends Error {}
export class CalendarAccessError extends Error {}
/** The server has no OAuth client configured. */
export class CalendarConfigurationError extends Error {}
/** The OAuth redirect was refused, forged, or missing required access. */
export class CalendarOAuthError extends Error {}
export class CalendarNotConnectedError extends Error {}
/** The stored grant was revoked or expired; the student must connect again. */
export class CalendarReconnectRequiredError extends Error {}
export class CalendarScheduleUnavailableError extends Error {}
/** The provider API failed or could not be reached. */
export class CalendarProviderError extends Error {}

export class CalendarTermChoiceError extends Error {
  constructor(readonly terms: Array<{ id: string; label: string }>) {
    super(terms.length
      ? "More than one academic term is current. Choose a term on your schedule, then sync."
      : "There is no current academic term to sync.");
  }
}
