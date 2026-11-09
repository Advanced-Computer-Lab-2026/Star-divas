/**
 * File overview: Requirements 123–126 rules. Coordinators and Administrators
 * read, filter, search and export the schedule processing/reopening history.
 */
import {
  SCHEDULE_HISTORY_ACTION_LABELS,
  SCHEDULE_HISTORY_EXPORT_LIMIT,
  SCHEDULE_HISTORY_PAGE_SIZE,
  SCHEDULE_HISTORY_ROLES,
} from "@/constants/scheduleActivity";
import type {
  ScheduleActivityActor,
  ScheduleActivityExportFile,
  ScheduleActivityExportFormat,
  ScheduleActivityPage,
  ScheduleActivityQuery,
  ScheduleActivityRepository,
} from "@/types/scheduleActivity.types";
import { createScheduleActivityCsv, createScheduleActivityPdf } from "@/utils/scheduleActivityExport.utils";
import { cairoDateString } from "@/utils/termDates";

export class ScheduleActivityAuthenticationError extends Error {}
export class ScheduleActivityAccessError extends Error {}
export class ScheduleActivityExportLimitError extends Error {}

type Filters = Omit<ScheduleActivityQuery, "page">;

function displayDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function describeScheduleActivityFilters(filters: Filters): string {
  const parts = [
    filters.studentId ? `Student ${filters.studentId}` : "All advising students",
    filters.action ? `Action: ${SCHEDULE_HISTORY_ACTION_LABELS[filters.action]}` : "Actions: processed and reopened",
  ];
  if (filters.fromDate || filters.toDate) {
    parts.push(`Dates: ${filters.fromDate ? displayDate(filters.fromDate) : "any"} to ${filters.toDate ? displayDate(filters.toDate) : "any"}`);
  }
  if (filters.search) parts.push(`Search: "${filters.search}"`);
  return parts.join(" - ");
}

export class ScheduleActivityService {
  constructor(
    private readonly repository: ScheduleActivityRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private authorize(actor: ScheduleActivityActor | null) {
    if (!actor) throw new ScheduleActivityAuthenticationError("Sign in to view the schedule activity history.");
    if (actor.accountStatus !== "active" || !(SCHEDULE_HISTORY_ROLES as readonly string[]).includes(actor.role)) {
      throw new ScheduleActivityAccessError("Only Coordinators and Administrators can view the schedule activity history.");
    }
  }

  async list(actor: ScheduleActivityActor | null, query: ScheduleActivityQuery): Promise<ScheduleActivityPage> {
    this.authorize(actor);
    const pageSize = SCHEDULE_HISTORY_PAGE_SIZE;
    const { page, ...filters } = query;
    const result = await this.repository.list(filters, (page - 1) * pageSize, pageSize);
    return {
      entries: result.entries,
      total: result.total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
    };
  }

  /** Exports every entry matching the displayed filters and search, not only the current page. */
  async export(
    actor: ScheduleActivityActor | null,
    filters: Filters,
    format: ScheduleActivityExportFormat,
  ): Promise<ScheduleActivityExportFile> {
    this.authorize(actor);
    const result = await this.repository.list(filters, 0, SCHEDULE_HISTORY_EXPORT_LIMIT + 1);
    if (result.total > SCHEDULE_HISTORY_EXPORT_LIMIT) {
      throw new ScheduleActivityExportLimitError(
        `${result.total} entries match. Narrow the filters to ${SCHEDULE_HISTORY_EXPORT_LIMIT.toLocaleString("en-US")} or fewer to export.`,
      );
    }
    const generatedAt = this.now();
    const name = `schedule-activity-history${filters.studentId ? `-${filters.studentId}` : ""}-${cairoDateString(generatedAt)}`;
    if (format === "csv") {
      return { filename: `${name}.csv`, contentType: "text/csv; charset=utf-8", body: createScheduleActivityCsv(result.entries) };
    }
    return {
      filename: `${name}.pdf`,
      contentType: "application/pdf",
      body: await createScheduleActivityPdf(result.entries, { generatedAt, filterSummary: describeScheduleActivityFilters(filters) }),
    };
  }
}
