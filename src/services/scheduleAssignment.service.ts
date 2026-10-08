// src/services/scheduleAssignment.service.ts
import { Types } from "mongoose";
import type { IUserDocument } from "@/models/User";
import {
  scheduleAssignmentRepository,
  ScheduleAssignmentRepository,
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

export class AssignmentDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssignmentDataError";
  }
}

export class ScheduleAssignmentService {
  constructor(
    private readonly repo: ScheduleAssignmentRepository = scheduleAssignmentRepository
  ) {}

  /**
   * Requirement 30: Coordinator assign or reassign normal students to a standard schedule group.
   * A student's processed schedule is created from the assigned group's published template.
   */
  async assignStudentToGroup(
    input: AssignStudentGroupInput,
    actor: IUserDocument | null
  ): Promise<AssignStudentGroupResult> {
    // 1. Authorization checks
    if (!actor) {
      throw new AssignmentAuthenticationError();
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      throw new AssignmentAuthorizationError();
    }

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

    // 4. Capacity checking across all template slots
    const courseCodes = Array.from(new Set(template.slots.map((s) => s.courseCode)));
    const offerings = await this.repo.findCourseOfferingsForSlots(input.termId, courseCodes);

    // Existing schedule check
    const existingSchedule = await this.repo.findExistingSchedule(studentId, input.termId);
    const isSameGroup = existingSchedule?.studyGroup === template.studyGroup;

    if (!isSameGroup) {
      for (const tSlot of template.slots) {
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

      // 5. Adjust slot capacities
      // Decrement previous schedule slots if reassigning
      if (existingSchedule && existingSchedule.assignedSlots && existingSchedule.assignedSlots.length > 0) {
        await this.repo.decrementSlotAssignedCounts(
          input.termId,
          existingSchedule.assignedSlots.map((s) => ({
            courseCode: s.courseCode,
            slotId: s.slotId,
          }))
        );
      }

      // Increment new template slots
      await this.repo.incrementSlotAssignedCounts(
        input.termId,
        template.slots.map((s) => ({
          courseCode: s.courseCode,
          slotId: s.slotId,
        }))
      );
    }

    // 6. Calculate total credit hours from course catalogue
    const catalogueCourses = await this.repo.findCoursesByCodes(courseCodes);
    const creditMap = new Map(catalogueCourses.map((c) => [c.code, c.creditHours ?? 0]));
    const totalCreditHours = courseCodes.reduce((sum, code) => sum + (creditMap.get(code) ?? 0), 0);

    // 7. Upsert processed Schedule
    const newVersion = (existingSchedule?.version ?? 0) + 1;
    const processedSchedule = await this.repo.upsertStudentSchedule({
      studentId,
      term: new Types.ObjectId(input.termId),
      academicYear: template.academicYear,
      season: template.season,
      studentType: "normalStudent",
      studyGroup: template.studyGroup,
      status: "processed",
      version: newVersion,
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

    // 8. Update student user's studyGroup and workflowStatus
    await this.repo.updateStudentUserGroup(studentId, template.studyGroup);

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
