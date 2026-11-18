/**
 * Next.js calls `register` once when a server instance starts.
 * Requirement 121: start the advising-deadline reminder check (Node.js only).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAdvisingReminderScheduler } = await import("@/lib/advisingReminderScheduler");
    startAdvisingReminderScheduler();
  }
}
