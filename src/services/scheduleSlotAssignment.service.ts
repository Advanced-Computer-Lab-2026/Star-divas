/**
 * File overview: Service for assigning an advising student's lecture, tutorial,
 * and lab slots for a selected course (Requirement 76).
 * Enforces role authorization, advising deadlines, timetable clash prevention,
 * component completeness, and atomic capacity seat reservations.
 */

import type { IUserDocument } from "@/models/User";
import { isTimeOverlapping } from "@/utils/slot.utils";
import { isDeadlinePassed } from "@/utils/termDates";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import type { SlotType, TimetableDay, ScheduleStatus } from "@/constants";
import {
  ScheduleSlotAssignmentRepository,
  scheduleSlotAssignmentRepository,
  SlotReservationConflictError,
} from "@/repositories/scheduleSlotAssignment.repository";
import type {
  AssignCourseSlotsInput,
  AssignCourseSlotsResult,
  AssignedSlotDTO,
} from "@/types/scheduleSlot.types";

export class SlotAssignmentAuthenticationError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "SlotAssignmentAuthenticationError";
  }
}

export class SlotAssignmentAuthorizationError extends Error {
  constructor(message = "Only advisors, coordinators, and administrators can assign schedule slots.") {
    super(message);
    this.name = "SlotAssignmentAuthorizationError";
  }
}

export class SlotAssignmentNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotAssignmentNotFoundError";
  }
}

export class SlotAssignmentStudentRoleError extends Error {
  constructor(message = "Slot assignments apply only to advising students") {
    super(message);
    this.name = "SlotAssignmentStudentRoleError";
  }
}

export class SlotAssignmentDeadlineError extends Error {
  constructor(message = "Advising deadline has passed for this academic term") {
    super(message);
    this.name = "SlotAssignmentDeadlineError";
  }
}

export class SlotAssignmentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotAssignmentValidationError";
  }
}

export class SlotAssignmentConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotAssignmentConflictError";
  }
}

export class SlotAssignmentClashError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotAssignmentClashError";
  }
}

export class SlotAssignmentCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotAssignmentCapacityError";
  }
}

export class ScheduleSlotAssignmentService {
  constructor(
    private readonly repo: ScheduleSlotAssignmentRepository = scheduleSlotAssignmentRepository
  ) {}

  /**
   * Authorizes that the actor is an active Coordinator, Administrator, or in-system Advisor.
   */
  authorizeStaff(actor: IUserDocument | null): void {
    if (!actor || actor.accountStatus !== "active") {
      throw new SlotAssignmentAuthenticationError();
    }
    if (actor.role === "coordinator" || actor.role === "administrator") {
      return;
    }
    if (actor.role === "advisor") {
      if (isRemovedAdvisor(actor)) {
        throw new SlotAssignmentAuthorizationError(REMOVED_ADVISOR_MESSAGE);
      }
      return;
    }
    throw new SlotAssignmentAuthorizationError();
  }

  /**
   * Requirement 76: Assign a student's lecture, tutorial, and lab slots for a selected course.
   * Prevents timetable clashes and updates remaining capacity atomically.
   */
  async assignCourseSlots(
    input: AssignCourseSlotsInput,
    actor: IUserDocument | null
  ): Promise<AssignCourseSlotsResult> {
    // 1. Authorization
    this.authorizeStaff(actor);

    // 2. Student validation
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentNotFoundError(`Student '${input.studentId}' not found.`);
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentStudentRoleError(
        `Student '${input.studentId}' is a normal student. Slot assignment applies only to advising students.`
      );
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentStudentRoleError(
        `Student account '${input.studentId}' is inactive.`
      );
    }

    // 3. Term and advising deadline validation
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentNotFoundError(`Academic term not found.`);
    }
    if (term.advisingDeadline && isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError(
        "Advising deadline has passed for this academic term."
      );
    }

    // 4. Course offering validation
    const offering = await this.repo.findCourseOffering(input.termId, input.courseCode);
    if (!offering) {
      throw new SlotAssignmentNotFoundError(
        `Course offering for '${input.courseCode}' not found in the selected term.`
      );
    }
    if (!offering.isPublished) {
      throw new SlotAssignmentConflictError(
        `Cannot assign slots from an unpublished offering for '${input.courseCode}'.`
      );
    }

    // 5. Catalogue course validation
    const course = await this.repo.findCourse(input.courseCode);
    if (!course) {
      throw new SlotAssignmentNotFoundError(
        `Course catalogue record for '${input.courseCode}' not found.`
      );
    }
    const courseCreditHours =
      typeof course.creditHours === "number" && course.creditHours > 0
        ? course.creditHours
        : (course.lectureHours ?? 0) + (course.tutorialHours ?? 0) + (course.labHours ?? 0);

    // 6. Slot selection integrity & component completeness
    const slotMap = new Map(offering.slots.map((s) => [s.slotId, s]));
    for (const slotId of input.slotIds) {
      if (!slotMap.has(slotId)) {
        throw new SlotAssignmentValidationError(
          `Slot '${slotId}' does not belong to offering '${input.courseCode}'.`
        );
      }
    }

    const selectedSlots = input.slotIds.map((id) => slotMap.get(id)!);

    // Verify unique component types among selected slots
    const seenTypes = new Set<string>();
    for (const slot of selectedSlots) {
      const typeLower = slot.type.toLowerCase();
      if (seenTypes.has(typeLower)) {
        throw new SlotAssignmentValidationError(
          `Cannot assign multiple ${typeLower} slots for course '${input.courseCode}'.`
        );
      }
      seenTypes.add(typeLower);
    }

    // Requirement 76: "assign a student's lecture, tutorial and lab slots for a selected course"
    // Check that every component type present in the offering is assigned
    const offeringTypes = new Set(offering.slots.map((s) => s.type.toLowerCase()));
    for (const requiredType of offeringTypes) {
      if (!seenTypes.has(requiredType)) {
        throw new SlotAssignmentValidationError(
          `Course '${input.courseCode}' requires a ${requiredType} slot to be selected.`
        );
      }
    }

    // 7. Timetable clash prevention: Internal collisions among selected slots
    for (let i = 0; i < selectedSlots.length; i++) {
      for (let j = i + 1; j < selectedSlots.length; j++) {
        const slotA = selectedSlots[i];
        const slotB = selectedSlots[j];
        if (
          slotA.day === slotB.day &&
          isTimeOverlapping(slotA.startTime, slotA.endTime, slotB.startTime, slotB.endTime)
        ) {
          throw new SlotAssignmentClashError(
            `Timetable clash between selected slots: '${slotA.type}' (${slotA.startTime}-${slotA.endTime}) and '${slotB.type}' (${slotB.startTime}-${slotB.endTime}) on ${slotA.day}.`
          );
        }
      }
    }

    // 8. Timetable clash prevention: Collisions with existing schedule slots
    const existingSchedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (existingSchedule) {
      if (existingSchedule.status === "processed") {
        throw new SlotAssignmentConflictError(
          "Cannot modify a processed schedule. Reopen the schedule first."
        );
      }
      if (existingSchedule.status === "readyForStudentReview") {
        throw new SlotAssignmentConflictError(
          "Cannot modify a schedule that is Ready for Student Review. Reopen or return to draft first."
        );
      }

      const alreadyAssigned = existingSchedule.assignedSlots.some(
        (s) => s.courseCode === input.courseCode
      );
      if (alreadyAssigned) {
        throw new SlotAssignmentConflictError(
          `Slots for course '${input.courseCode}' are already assigned. Use change slot or remove slot to modify them.`
        );
      }

      for (const newSlot of selectedSlots) {
        for (const existingSlot of existingSchedule.assignedSlots) {
          if (
            newSlot.day === existingSlot.day &&
            isTimeOverlapping(
              newSlot.startTime,
              newSlot.endTime,
              existingSlot.startTime,
              existingSlot.endTime
            )
          ) {
            throw new SlotAssignmentClashError(
              `Timetable clash: '${input.courseCode} ${newSlot.type}' on ${newSlot.day} (${newSlot.startTime}-${newSlot.endTime}) clashes with existing '${existingSlot.courseCode} ${existingSlot.type}' (${existingSlot.startTime}-${existingSlot.endTime}).`
            );
          }
        }
      }
    }

    // 9. Capacity check (pre-check before attempting atomic write)
    for (const slot of selectedSlots) {
      if (
        slot.remainingCapacity <= 0 ||
        (slot.assignedCount !== undefined && slot.assignedCount >= slot.maxCapacity)
      ) {
        throw new SlotAssignmentCapacityError(
          `Slot '${slot.slotId}' has no remaining capacity (0 seats available).`
        );
      }
    }

    // 10. Atomic commit with capacity reservation and schedule update
    const mappedSlots: AssignedSlotDTO[] = selectedSlots.map((s) => ({
      courseCode: input.courseCode,
      slotId: s.slotId,
      type: s.type.toLowerCase() as SlotType,
      day: s.day as TimetableDay,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
    }));

    try {
      const schedule = await this.repo.commitAssignSlots({
        studentId: input.studentId,
        termId: input.termId,
        academicYear: term.academicYear,
        season: term.season,
        courseCode: input.courseCode,
        courseCreditHours,
        newSlots: mappedSlots,
      });

      return {
        scheduleId: String((schedule as unknown as { _id?: unknown })._id ?? ""),
        studentId: schedule.studentId,
        termId: schedule.term.toString(),
        courseCode: input.courseCode,
        assignedSlots: mappedSlots,
        totalCreditHours: schedule.totalCreditHours,
        scheduleStatus: schedule.status as ScheduleStatus,
        version: schedule.version,
      };
    } catch (err) {
      if (err instanceof SlotReservationConflictError) {
        throw new SlotAssignmentCapacityError(err.message);
      }
      throw err;
    }
  }
}

export const scheduleSlotAssignmentService = new ScheduleSlotAssignmentService();
