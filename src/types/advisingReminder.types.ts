/**
 * File overview: Contracts for requirement 121, reminders to Advisors and
 * Coordinators before the advising deadline about schedules that remain open.
 */
import type { AdvisingReminderEmailStatus, AdvisingReminderStage } from "@/constants/advisingReminders";

export interface ReminderTerm {
  id: string;
  academicYear: string;
  season: string;
  /** YYYY-MM-DD; the deadline is inclusive through the end of this Cairo day. */
  advisingDeadline: string;
}

export interface ReminderStudent {
  studentId: string;
  fullName: string;
  assignedAdvisorId: string | null;
  /** `notStarted` when the student has no schedule for the term yet. */
  scheduleStatus: string;
}

export interface ReminderStaff {
  id: string;
  fullName: string;
  email: string;
  role: "advisor" | "coordinator";
}

export interface ReminderRecord {
  emailStatus: AdvisingReminderEmailStatus;
  emailAttempts: number;
}

export interface AdvisingReminderRepository {
  findTermsWithDeadlineBetween(fromDate: string, toDate: string): Promise<ReminderTerm[]>;
  findAdvisingStudents(termId: string): Promise<ReminderStudent[]>;
  findActiveAdvisors(ids: string[]): Promise<ReminderStaff[]>;
  findActiveCoordinators(): Promise<ReminderStaff[]>;
  findReminder(recipientId: string, termId: string, deadline: string, stage: AdvisingReminderStage): Promise<ReminderRecord | null>;
  /** Creates the reminder row once; returns the stored row either way. */
  ensureReminder(input: {
    recipientId: string; recipientRole: ReminderStaff["role"]; termId: string; deadline: string;
    stage: AdvisingReminderStage; openCount: number; notificationId: string; emailStatus: AdvisingReminderEmailStatus;
  }): Promise<ReminderRecord>;
  recordEmail(recipientId: string, termId: string, deadline: string, stage: AdvisingReminderStage, result: {
    status: "sent" | "failed"; messageId?: string; error?: string;
  }): Promise<void>;
}

export interface ReminderNotifier {
  publish(input: {
    recipientId: string; eventKey: string; title: string; message: string; category: "schedule";
    actionUrl: string; relatedEntity: { entityType: string; entityId: string };
  }): Promise<{ id: string }>;
}

export interface ReminderMailer {
  enabled(): boolean;
  send(input: { to: string; subject: string; text: string }): Promise<string>;
}

export interface AdvisingReminderRunSummary {
  termsChecked: number;
  remindersPublished: number;
  emailsSent: number;
  emailsFailed: number;
}
