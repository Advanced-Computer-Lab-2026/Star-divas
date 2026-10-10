// src/services/scheduleTemplate.service.ts
import {
  scheduleTemplateRepository,
  ScheduleTemplateRepository,
} from "@/repositories/scheduleTemplate.repository";
import { termRepository, TermRepository } from "@/repositories/term.repository";
import {
  courseOfferingRepository,
  CourseOfferingRepository,
} from "@/repositories/courseOffering.repository";
import type { IUserDocument } from "@/models/User";
import type { IScheduleTemplateDocument } from "@/models/ScheduleTemplate";
import type {
  CreateScheduleTemplateInput,
  UpdateScheduleTemplateInput,
  ScheduleTemplateDetail,
  ScheduleTemplateSummary,
  IScheduleSlot,
  IScheduleTemplate,
} from "@/types/scheduleTemplate.types";
import { isTimeOverlapping, timeToMinutes } from "@/utils/slot.utils";

export class ScheduleTemplateConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleTemplateConflictError";
  }
}

export class ScheduleTemplateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleTemplateValidationError";
  }
}

export class ScheduleTemplateAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleTemplateAuthorizationError";
  }
}

export class ScheduleTemplateAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleTemplateAuthenticationError";
  }
}

export class ScheduleTemplateNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleTemplateNotFoundError";
  }
}

/**
 * Service orchestrating business logic and workflows for Schedule Templates (Requirement 28).
 */
export class ScheduleTemplateService {
  constructor(
    private readonly templateRepo: ScheduleTemplateRepository = scheduleTemplateRepository,
    private readonly termRepo: TermRepository = termRepository,
    private readonly offeringRepo: CourseOfferingRepository = courseOfferingRepository
  ) {}

  /**
   * Requirement 28: Create a standard schedule template for normal students
   * by major, semester and study group.
   */
  async createScheduleTemplate(
    input: CreateScheduleTemplateInput,
    actor: IUserDocument | null
  ): Promise<ScheduleTemplateDetail> {
    // 1. Authorization: Only coordinators and administrators can create standard schedule templates
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to create a schedule template.");
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      throw new ScheduleTemplateAuthorizationError(
        "Only coordinators and administrators can create standard schedule templates."
      );
    }

    // 2. Term verification: Ensure the term exists and populate academicYear and season
    const termDoc = await this.termRepo.findById(input.term);
    if (!termDoc) {
      throw new ScheduleTemplateValidationError("Academic term not found.");
    }

    const academicYear = termDoc.academicYear;
    const season = termDoc.season;

    // 3. Uniqueness constraint: Compound unique { term, major, semester, studyGroup }
    const alreadyExists = await this.templateRepo.exists(
      input.term,
      input.major,
      input.semester,
      input.studyGroup
    );
    if (alreadyExists) {
      throw new ScheduleTemplateConflictError(
        `A standard schedule template already exists for ${input.major} Semester ${input.semester} Group ${input.studyGroup} in this term.`
      );
    }

    // 4. Validate slots existence
    if (!input.slots || input.slots.length === 0) {
      throw new ScheduleTemplateValidationError(
        "A schedule template must include at least one slot."
      );
    }

    // 5. Validate time order, collisions, and published offering membership
    await this.validateSlots(input.term, input.slots);

    // 6. Persist to database
    const created = await this.templateRepo.create({
      academicYear,
      term: input.term,
      season,
      faculty: input.faculty ?? "MET",
      major: input.major,
      semester: input.semester,
      studyGroup: input.studyGroup,
      isPublished: input.isPublished ?? false,
      slots: input.slots.map((s) => ({
        courseCode: s.courseCode.trim().toUpperCase(),
        slotId: s.slotId.trim(),
        type: s.type,
        day: s.day,
        startTime: s.startTime.trim(),
        endTime: s.endTime.trim(),
        room: s.room.trim(),
      })),
    });

    return this.toDetail(created);
  }

  /**
   * Requirement 29: Update an existing standard schedule template by its ID.
   */
  async updateScheduleTemplate(
    id: string,
    input: UpdateScheduleTemplateInput,
    actor?: IUserDocument | null
  ): Promise<ScheduleTemplateDetail> {
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to update a schedule template.");
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      throw new ScheduleTemplateAuthorizationError(
        "You are not authorized to update schedule templates."
      );
    }

    const existing = await this.templateRepo.findById(id);
    if (!existing) {
      throw new ScheduleTemplateNotFoundError(`Schedule template not found with ID: ${id}`);
    }

    const targetMajor = input.major ?? existing.major;
    const targetSemester = input.semester ?? existing.semester;
    const targetStudyGroup = input.studyGroup ?? existing.studyGroup;

    // If cohort parameters are being changed, verify uniqueness
    if (
      input.major !== undefined ||
      input.semester !== undefined ||
      input.studyGroup !== undefined
    ) {
      const termIdStr = existing.term.toString();
      const conflictExists = await this.templateRepo.existsOther(
        termIdStr,
        targetMajor,
        targetSemester,
        targetStudyGroup,
        id
      );

      if (conflictExists) {
        throw new ScheduleTemplateConflictError(
          `A schedule template already exists for ${targetMajor} Semester ${targetSemester} Group ${targetStudyGroup} in this term.`
        );
      }
    }

    // If slots are updated, validate them
    if (input.slots !== undefined) {
      if (input.slots.length === 0) {
        throw new ScheduleTemplateValidationError(
          "A schedule template must include at least one slot."
        );
      }
      await this.validateSlots(existing.term.toString(), input.slots);
    }

    const updatePayload: Partial<IScheduleTemplate> = {};
    if (input.major !== undefined) updatePayload.major = input.major;
    if (input.semester !== undefined) updatePayload.semester = input.semester;
    if (input.studyGroup !== undefined) updatePayload.studyGroup = input.studyGroup;
    if (input.isPublished !== undefined) updatePayload.isPublished = input.isPublished;
    if (input.slots !== undefined) {
      updatePayload.slots = input.slots.map((s) => ({
        courseCode: s.courseCode.trim().toUpperCase(),
        slotId: s.slotId.trim(),
        type: s.type,
        day: s.day,
        startTime: s.startTime.trim(),
        endTime: s.endTime.trim(),
        room: s.room.trim(),
      }));
    }

    const updated = await this.templateRepo.update(id, updatePayload);
    if (!updated) {
      throw new ScheduleTemplateNotFoundError(`Schedule template not found with ID: ${id}`);
    }

    return this.toDetail(updated);
  }

  /**
   * Delete a standard schedule template that no student schedule was created from.
   */
  async deleteScheduleTemplate(
    id: string,
    actor?: IUserDocument | null
  ): Promise<{ id: string }> {
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to delete a schedule template.");
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      throw new ScheduleTemplateAuthorizationError(
        "You are not authorized to delete schedule templates."
      );
    }

    const existing = await this.templateRepo.findById(id);
    if (!existing) {
      throw new ScheduleTemplateNotFoundError(`Schedule template not found with ID: ${id}`);
    }

    const inUseCount = await this.templateRepo.countSchedulesForCohort(
      existing.term.toString(),
      existing.major,
      existing.semester,
      existing.studyGroup
    );
    if (inUseCount > 0) {
      throw new ScheduleTemplateConflictError(
        `This template is in use by ${inUseCount} student ${inUseCount === 1 ? "schedule" : "schedules"}. Reassign those students first.`
      );
    }

    const deleted = await this.templateRepo.delete(id);
    if (!deleted) {
      throw new ScheduleTemplateNotFoundError(`Schedule template not found with ID: ${id}`);
    }

    return { id: deleted._id.toString() };
  }

  /**
   * Get schedule template details by ID.
   */
  async getTemplateDetails(
    id: string,
    actor?: IUserDocument | null
  ): Promise<ScheduleTemplateDetail> {
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to view schedule template details.");
    }
    if (
      actor.role !== "coordinator" &&
      actor.role !== "administrator" &&
      actor.role !== "advisor"
    ) {
      throw new ScheduleTemplateAuthorizationError(
        "You are not authorized to view schedule templates."
      );
    }

    const template = await this.templateRepo.findById(id);
    if (!template) {
      throw new ScheduleTemplateNotFoundError(`Schedule template not found with ID: ${id}`);
    }

    return this.toDetail(template);
  }

  /**
   * Helper to validate slots time order, internal collisions, and published offering membership.
   */
  private async validateSlots(termId: string, slots: IScheduleSlot[]): Promise<void> {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const startMin = timeToMinutes(slot.startTime);
      const endMin = timeToMinutes(slot.endTime);

      if (startMin >= endMin) {
        throw new ScheduleTemplateValidationError(
          `Slot for ${slot.courseCode} (${slot.type}): startTime (${slot.startTime}) must be earlier than endTime (${slot.endTime}).`
        );
      }

      // Check collision against subsequent slots in the template
      for (let j = i + 1; j < slots.length; j++) {
        const other = slots[j];
        if (slot.day === other.day) {
          if (isTimeOverlapping(slot.startTime, slot.endTime, other.startTime, other.endTime)) {
            throw new ScheduleTemplateValidationError(
              `Timetable clash detected: "${slot.courseCode} ${slot.type}" clashes with "${other.courseCode} ${other.type}" on ${slot.day} (${slot.startTime}–${slot.endTime} vs ${other.startTime}–${other.endTime}).`
            );
          }
        }
      }
    }

    // Validate that each slot belongs to a published course offering in this academic term
    for (const slot of slots) {
      const offering = await this.offeringRepo.findByTermAndCourse(
        termId,
        slot.courseCode
      );

      if (!offering) {
        throw new ScheduleTemplateValidationError(
          `No course offering found for ${slot.courseCode} in this academic term.`
        );
      }

      if (!offering.isPublished) {
        throw new ScheduleTemplateValidationError(
          `Course offering for ${slot.courseCode} is not published. A schedule template can only include slots from published course offerings.`
        );
      }

      const catalogueCourse = await this.offeringRepo.findCourseById(
        offering.courseId.toString()
      );
      if (!catalogueCourse || catalogueCourse.code !== slot.courseCode) {
        throw new ScheduleTemplateValidationError(
          `Course offering for ${slot.courseCode} is not linked to a matching catalogue course.`
        );
      }

      const matchingSlot = offering.slots.find((s) => s.slotId === slot.slotId);
      if (!matchingSlot) {
        throw new ScheduleTemplateValidationError(
          `Slot identifier '${slot.slotId}' does not exist in the published offering for ${slot.courseCode}.`
        );
      }
    }
  }

  /**
   * List schedule templates for an optional term with optional cohort filters.
   * If termId is omitted or "all", templates across all terms are returned.
   */
  async listTemplates(
    termId?: string,
    filters?: { major?: string; semester?: number; studyGroup?: number },
    actor?: IUserDocument | null
  ): Promise<ScheduleTemplateSummary[]> {
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to view schedule templates.");
    }
    if (
      actor.role !== "coordinator" &&
      actor.role !== "administrator" &&
      actor.role !== "advisor"
    ) {
      throw new ScheduleTemplateAuthorizationError(
        "You are not authorized to view schedule templates."
      );
    }

    const templates = await this.templateRepo.findAll({
      term: termId && termId !== "all" ? termId : undefined,
      ...filters,
    });
    return templates.map((t) => this.toSummary(t));
  }

  /**
   * Retrieve available academic terms for coordinators to configure templates.
   */
  async getAvailableTerms(actor?: IUserDocument | null): Promise<Array<{
    id: string;
    label: string;
    academicYear: string;
    season: string;
    termStart: string;
    termEnd: string;
  }>> {
    if (!actor) {
      throw new ScheduleTemplateAuthenticationError("Sign in to view academic terms.");
    }
    if (
      actor.role !== "coordinator" &&
      actor.role !== "administrator" &&
      actor.role !== "advisor"
    ) {
      throw new ScheduleTemplateAuthorizationError(
        "You are not authorized to view academic terms."
      );
    }

    const terms = await this.termRepo.findAll();
    return terms.map((t) => ({
      id: t._id.toString(),
      label: `${t.season} ${t.academicYear}`,
      academicYear: t.academicYear,
      season: t.season,
      termStart: new Date(t.termStart).toISOString().slice(0, 10),
      termEnd: new Date(t.termEnd).toISOString().slice(0, 10),
    }));
  }

  /**
   * Helper to format a ScheduleTemplate document into ScheduleTemplateDetail.
   */
  private toDetail(doc: IScheduleTemplateDocument): ScheduleTemplateDetail {
    const raw = doc.toObject ? doc.toObject() : doc;
    return {
      id: doc._id.toString(),
      _id: doc._id.toString(),
      academicYear: doc.academicYear,
      term: doc.term.toString(),
      season: doc.season,
      faculty: doc.faculty,
      major: doc.major,
      semester: doc.semester,
      studyGroup: doc.studyGroup,
      isPublished: doc.isPublished,
      slots: doc.slots.map((s) => ({
        courseCode: s.courseCode,
        slotId: s.slotId,
        type: s.type,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
      })),
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  /**
   * Helper to format a ScheduleTemplate document into ScheduleTemplateSummary.
   */
  private toSummary(doc: IScheduleTemplateDocument): ScheduleTemplateSummary {
    return {
      id: doc._id.toString(),
      _id: doc._id.toString(),
      academicYear: doc.academicYear,
      term: doc.term.toString(),
      season: doc.season,
      faculty: doc.faculty,
      major: doc.major,
      semester: doc.semester,
      studyGroup: doc.studyGroup,
      isPublished: doc.isPublished,
      totalSlots: doc.slots.length,
      slots: doc.slots,
      createdAt: doc.createdAt?.toISOString(),
    };
  }
}

export const scheduleTemplateService = new ScheduleTemplateService();
