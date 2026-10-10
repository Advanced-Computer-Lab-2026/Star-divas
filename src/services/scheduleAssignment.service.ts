// src/services/scheduleAssignment.service.ts
import type { IUserDocument } from "@/models/User";
import {
  scheduleAssignmentRepository,
  ScheduleAssignmentRepository,
  SlotReservationConflictError,
} from "@/repositories/scheduleAssignment.repository";
import type {
  AssignStudentGroupInput,
  AssignStudentGroupResult,
} from "@/types/schedule.types";

export class AssignmentAuthenticationError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "AssignmentAuthenticationError";
  }
}

export class AssignmentAuthorizationError extends Error {
  constructor(message = "Only coordinators and administrators can assign schedules") {
    super(message);
    this.name = "AssignmentAuthorizationError";
  }
}

export class AssignmentStudentNotFoundError extends Error {
  constructor(message = "Student not found") {
    super(message);
    this.name = "AssignmentStudentNotFoundError";
  }
}

export class AssignmentInvalidStudentRoleError extends Error {
  constructor(message = "Only normal students can be assigned to a standard schedule template") {
    super(message);
    this.name = "AssignmentInvalidStudentRoleError";
  }
}

export class AssignmentTemplateNotFoundError extends Error {
  constructor(message = "No standard schedule template found for this group and cohort") {
    super(message);
    this.name = "AssignmentTemplateNotFoundError";
  }
}

export class AssignmentTemplateNotPublishedError extends Error {
  constructor(message = "Cannot assign schedule: the selected template is not published") {
    super(message);
    this.name = "AssignmentTemplateNotPublishedError";
  }
}

export class AssignmentSlotCapacityExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssignmentSlotCapacityExceededError";
  }
}

export class AssignmentAlreadyInGroupError extends Error {
  constructor(message = "This student is already in that group.") {
    super(message);
    this.name = "AssignmentAlreadyInGroupError";
  }
}

export class AssignmentDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssignmentDataError";
  }
}

interface ComparableSlot {
  courseCode: string;
  slotId: string;
  day?: string;
  startTime?: string;
  endTime?: string;
  room?: string;
}

function slotKey(slot: ComparableSlot): string {
  return [slot.courseCode, slot.slotId, slot.day, slot.startTime, slot.endTime, slot.room].join("\u0000");
}

function haveSameSlots(current: readonly ComparableSlot[], next: readonly ComparableSlot[]): boolean {
  const currentKeys = new Set(current.map(slotKey));
  const nextKeys = new Set(next.map(slotKey));
  return currentKeys.size === nextKeys.size && [...nextKeys].every((key) => currentKeys.has(key));
}

export class ScheduleAssignmentService {
  constructor(
    private readonly repo: ScheduleAssignmentRepository = scheduleAssignmentRepository
  ) {}

  /**
   * Requirement 30: Coordinator assign or reassign normal students to a standard schedule group.
   * A student's processed schedule is created from the assigned group's published template.
   */
  /** Authorizes group assignment before the request body is parsed. */
  authorizeAssignment(actor: IUserDocument | null): void {
    if (!actor) {
      throw new AssignmentAuthenticationError();
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      throw new AssignmentAuthorizationError();
    }
  }

  async assignStudentToGroup(
    input: AssignStudentGroupInput,
    actor: IUserDocument | null
  ): Promise<AssignStudentGroupResult> {
    // 1. Authorization checks
    this.authorizeAssignment(actor);

    // 2. Student validation
    const student = await this.repo.findStudentByStudentId(input.studentId);
    if (!student) {
      throw new AssignmentStudentNotFoundError(`Student '${input.studentId}' not found.`);
    }
    if (student.role !== "normalStudent") {
      throw new AssignmentInvalidStudentRoleError(
        `Student '${input.studentId}' is an advising student. Standard schedule templates can only be assigned to normal students.`
      );
    }
    const studentId = student.studentId;
    if (!studentId || !student.major || student.currentSemester === undefined || student.currentSemester === null) {
      throw new AssignmentDataError(
        `Student '${input.studentId}' is missing major or semester profile details.`
      );
    }

    // 3. Template lookup & validation
    let template = input.templateId
      ? await this.repo.findTemplateById(input.templateId)
      : null;

    if (!template) {
      template = await this.repo.findTemplateByGroup(
        input.termId,
        student.major,
        student.currentSemester,
        input.studyGroup
      );
    }

    if (!template) {
      throw new AssignmentTemplateNotFoundError(
        `No standard schedule template found for ${student.major} Semester ${student.currentSemester} Group ${input.studyGroup}.`
      );
    }

    // Ensure template matches student's major and semester
    if (template.major !== student.major || template.semester !== student.currentSemester) {
      throw new AssignmentDataError(
        `Template cohort (${template.major} Sem ${template.semester}) does not match student cohort (${student.major} Sem ${student.currentSemester}).`
      );
    }

    // Enforce publication requirement (Requirement 30)
    if (!template.isPublished) {
      throw new AssignmentTemplateNotPublishedError(
        `Cannot assign schedule: template for Group ${template.studyGroup} (${template.major} Sem ${template.semester}) is in draft. Schedulers can only assign students to published templates.`
      );
    }

    if (!template.slots || template.slots.length === 0) {
      throw new AssignmentDataError(
        `Template for Group ${template.studyGroup} has no timetable slots.`
      );
    }

    // Re-submitting the current group is only meaningful after its template slots changed;
    // otherwise it would create an identical schedule version.
    const existingSchedule = await this.repo.findExistingSchedule(studentId, input.termId);
    if (
      existingSchedule &&
      existingSchedule.studyGroup === template.studyGroup &&
      haveSameSlots(existingSchedule.assignedSlots ?? [], template.slots)
    ) {
      throw new AssignmentAlreadyInGroupError();
    }

    // 4. Capacity checking across all template slots
    const courseCodes = Array.from(new Set(template.slots.map((s) => s.courseCode)));
    const offerings = await this.repo.findCourseOfferingsForSlots(input.termId, courseCodes);

    const existingSlotKeys = new Set((existingSchedule?.assignedSlots ?? []).map(
      (slot) => `${slot.courseCode}\u0000${slot.slotId}`,
    ));

    for (const tSlot of template.slots) {
      if (!existingSlotKeys.has(`${tSlot.courseCode}\u0000${tSlot.slotId}`)) {
        const offering = offerings.find((o) => o.courseCode === tSlot.courseCode);
        if (!offering) {
          throw new AssignmentDataError(
            `Published course offering not found for course '${tSlot.courseCode}'.`
          );
        }
        const offSlot = offering.slots?.find((s) => s.slotId === tSlot.slotId);
        if (!offSlot) {
          throw new AssignmentDataError(
            `Slot '${tSlot.slotId}' not found in course offering for '${tSlot.courseCode}'.`
          );
        }
        const currentAssigned = offSlot.assignedCount || 0;
        if (currentAssigned >= offSlot.maxCapacity) {
          throw new AssignmentSlotCapacityExceededError(
            `Cannot assign student: slot '${tSlot.slotId}' (${tSlot.courseCode} ${tSlot.type}) is at full capacity (${currentAssigned}/${offSlot.maxCapacity}).`
          );
        }
      }
    }

    // 6. Calculate total credit hours from course catalogue
    const catalogueCourses = await this.repo.findCoursesByCodes(courseCodes);
    const catalogueCodes = new Set(catalogueCourses.map((course) => course.code));
    const missingCourseCodes = courseCodes.filter((code) => !catalogueCodes.has(code));
    if (missingCourseCodes.length > 0) {
      throw new AssignmentDataError(
        `Cannot assign schedule: catalogue records are missing for ${missingCourseCodes.join(", ")}.`
      );
    }
    const creditMap = new Map(catalogueCourses.map((c) => [c.code, c.creditHours ?? 0]));
    const totalCreditHours = courseCodes.reduce((sum, code) => sum + (creditMap.get(code) ?? 0), 0);

    // 7. Reserve capacities, upsert the processed schedule, and update the
    // student's group in one transaction. The repository rechecks capacity.
    let processedSchedule;
    try {
      processedSchedule = await this.repo.commitAssignment({
      studentId,
      termId: input.termId,
      academicYear: template.academicYear,
      season: template.season,
      studyGroup: template.studyGroup,
      totalCreditHours,
      assignedSlots: template.slots.map((s) => ({
        courseCode: s.courseCode,
        slotId: s.slotId,
        type: s.type,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
      })),
      });
    } catch (error) {
      if (error instanceof SlotReservationConflictError) {
        throw new AssignmentSlotCapacityExceededError(error.message);
      }
      throw error;
    }

    const scheduleId =
      (processedSchedule as unknown as { _id?: { toString(): string } })._id?.toString() ??
      "";

    return {
      studentId,
      termId: input.termId,
      studyGroup: template.studyGroup,
      scheduleId,
      totalCreditHours,
      assignedSlotsCount: template.slots.length,
    };
  }
}

export const scheduleAssignmentService = new ScheduleAssignmentService();
