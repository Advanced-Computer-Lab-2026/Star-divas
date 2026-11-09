import "server-only";
import { mailerConfigured, sendSmtpEmail } from "@/lib/mailer";
import { advisingDeadlineReminderRepository } from "@/repositories/advisingDeadlineReminder.repository";
import { AdvisingDeadlineReminderService } from "@/services/advisingDeadlineReminder.service";
import { notificationPublisherService } from "@/services/notificationRuntime.service";

/**
 * Reminder emails are opt-in: set ADVISING_REMINDER_EMAILS=enabled (with SMTP
 * configured) so test runs never email real staff by accident.
 */
function remindersEmailEnabled(): boolean {
  return process.env.ADVISING_REMINDER_EMAILS?.trim().toLowerCase() === "enabled" && mailerConfigured();
}

export const advisingDeadlineReminderService = new AdvisingDeadlineReminderService(
  advisingDeadlineReminderRepository,
  notificationPublisherService,
  { enabled: remindersEmailEnabled, send: (input) => sendSmtpEmail(input) },
);
