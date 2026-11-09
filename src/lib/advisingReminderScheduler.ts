/**
 * File overview: Runs the requirement 121 reminder check shortly after the
 * server starts and then every hour while it keeps running. Started from
 * `src/instrumentation.ts`; each reminder is idempotent, so repeated or
 * overlapping checks never send a reminder twice.
 */
import { ADVISING_REMINDER_INTERVAL_MS, ADVISING_REMINDER_START_DELAY_MS } from "@/constants/advisingReminders";

const globalState = globalThis as typeof globalThis & { advisingReminderTimer?: ReturnType<typeof setInterval> };

export function startAdvisingReminderScheduler(): void {
  if (globalState.advisingReminderTimer) return;
  if (process.env.ADVISING_REMINDERS?.trim().toLowerCase() === "disabled" || !process.env.MONGODB_URI) return;

  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      const { advisingDeadlineReminderService } = await import("@/services/advisingDeadlineReminderRuntime.service");
      const summary = await advisingDeadlineReminderService.run();
      if (summary.remindersPublished || summary.emailsSent || summary.emailsFailed) {
        console.info("Advising deadline reminders:", summary);
      }
    } catch (error) {
      console.error("Advising deadline reminder check failed:", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };

  setTimeout(() => void check(), ADVISING_REMINDER_START_DELAY_MS).unref?.();
  globalState.advisingReminderTimer = setInterval(() => void check(), ADVISING_REMINDER_INTERVAL_MS);
  globalState.advisingReminderTimer.unref?.();
}
