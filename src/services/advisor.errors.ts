export class AdvisorError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AdvisorError";
  }
}

export const REMOVED_ADVISOR_MESSAGE = "You are no longer in the advising system. Contact your coordinator.";

/** Advisors removed from the advising system keep their account but lose every advising-workspace read and write. */
export function isRemovedAdvisor(actor: { role: string; inAdvisingSystem?: boolean }): boolean {
  return actor.role === "advisor" && actor.inAdvisingSystem !== true;
}
