import { selectedCourseCodes } from "@/utils/selectedCourses";
/**
 * File overview: Service for assigning an advising student's lecture, tutorial,
 * and lab slots for a selected course (Requirement 76).
 * Enforces role authorization, advising deadlines, timetable clash prevention,
 * component completeness, and atomic capacity seat reservations.
 */

import type { IUserDocument } from "@/models/User";
import { isTimeOverlapping } from "@/utils/slot.utils";
import { isDeadlinePassed } from "@/utils/termDates";
import { toScheduleActivityStaff } from "@/utils/scheduleActivity.utils";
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
  ChangeAssignedSlotInput,
  ChangeAssignedSlotResult,
  RemoveAssignedSlotInput,
  RemoveAssignedSlotResult,
  MarkReadyForReviewInput,
  MarkReadyForReviewResult,
  ProcessScheduleInput,
  ProcessScheduleResult,
  ReopenScheduleInput,
  ReopenScheduleResult,
} from "@/types/scheduleSlot.types";

export class SlotAssignmentAuthenticationError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "SlotAssignmentAuthenticationError";
  }
}

export class SlotAssignmentAuthorizationError extends Error {
  constructor(message = "Only advisors and coordinators can edit advising schedules.") {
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
   * Requirements 76–82 authorize an active Coordinator or in-system Advisor.
   */
  authorizeStaff(actor: IUserDocument | null): void {
    if (!actor || actor.accountStatus !== "active") {
      throw new SlotAssignmentAuthenticationError();
    }
    if (actor.role === "coordinator") {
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

    // 7. Existing schedule inspection
    const existingSchedule = this.repo.findSchedule
      ? await this.repo.findSchedule(input.studentId, input.termId)
      : null;
    if (
      existingSchedule?.selectedCourses
      && !selectedCourseCodes(existingSchedule.selectedCourses).includes(input.courseCode)
    ) {
      throw new SlotAssignmentConflictError(
        `Add ${input.courseCode} to the eligible draft courses before assigning its meeting slots.`
      );
    }
    const existingCourseSlots = existingSchedule
      ? existingSchedule.assignedSlots.filter((s) => s.courseCode === input.courseCode)
      : [];
    const existingCourseTypes = new Set(existingCourseSlots.map((s) => s.type.toLowerCase()));
    const offeringTypes = new Set(offering.slots.map((s) => s.type.toLowerCase()));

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

      // If all component types are already assigned or caller provides duplicate component types, reject with conflict
      const isFullyAssigned =
        offeringTypes.size > 0 &&
        [...offeringTypes].every((t) => existingCourseTypes.has(t));
      const hasDuplicateType = selectedSlots.some((slot) =>
        existingCourseTypes.has(slot.type.toLowerCase())
      );
      if (isFullyAssigned || hasDuplicateType) {
        throw new SlotAssignmentConflictError(
          `Slots for course '${input.courseCode}' are already assigned. Use change slot or remove slot to modify them.`
        );
      }
    }

    // Determine missing component types for this course
    const missingTypes = [...offeringTypes].filter((t) => !existingCourseTypes.has(t));

    // Check that every required missing component type is provided in the selection
    for (const requiredType of missingTypes) {
      if (!seenTypes.has(requiredType)) {
        throw new SlotAssignmentValidationError(
          `Course '${input.courseCode}' requires a ${requiredType} slot to be selected.`
        );
      }
    }

    // 8. Timetable clash prevention: Internal collisions among selected slots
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

    // Check clash between selected slots and already assigned slots of the same course
    for (const newSlot of selectedSlots) {
      for (const existingSameSlot of existingCourseSlots) {
        if (
          newSlot.day === existingSameSlot.day &&
          isTimeOverlapping(
            newSlot.startTime,
            newSlot.endTime,
            existingSameSlot.startTime,
            existingSameSlot.endTime
          )
        ) {
          throw new SlotAssignmentClashError(
            `Timetable clash: '${input.courseCode} ${newSlot.type}' (${newSlot.startTime}-${newSlot.endTime}) clashes with already assigned '${existingSameSlot.type}' (${existingSameSlot.startTime}-${existingSameSlot.endTime}) on ${newSlot.day}.`
          );
        }
      }
    }

    // Check clash against existing schedule slots from other courses
    if (existingSchedule) {
      for (const newSlot of selectedSlots) {
        for (const existingSlot of existingSchedule.assignedSlots) {
          if (existingSlot.courseCode === input.courseCode) continue;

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

  /**
   * Changes an already-assigned lecture, tutorial or lab slot for a student (Requirement 77).
   * Validates role, active advising student, advising deadline, slot type match,
   * capacity on the new slot, and prevents timetable clashes.
   */
  async changeAssignedSlot(
    actor: IUserDocument | null,
    input: ChangeAssignedSlotInput
  ): Promise<ChangeAssignedSlotResult> {
    // 1. Authorization
    this.authorizeStaff(actor);

    // 2. Target student check
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentValidationError(`Student '${input.studentId}' was not found.`);
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentValidationError(
        `Student '${input.studentId}' is not an advising student.`
      );
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentValidationError(
        `Cannot change schedule for inactive student '${input.studentId}'.`
      );
    }

    // 3. Term and advising deadline check
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentValidationError(`Academic term '${input.termId}' was not found.`);
    }
    if (term.advisingDeadline && isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError(
        "Advising deadline has passed for this term. Schedule modifications are closed."
      );
    }

    // 4. Fetch offering
    const offering = await this.repo.findCourseOffering(input.termId, input.courseCode);
    if (!offering) {
      throw new SlotAssignmentValidationError(
        `Course '${input.courseCode}' does not have an offering in term '${input.termId}'.`
      );
    }

    // 5. Fetch student's current schedule
    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule) {
      throw new SlotAssignmentValidationError(
        `No schedule exists for student '${input.studentId}' in term '${input.termId}'.`
      );
    }

    // 6. Find currently assigned old slot
    const oldSlot = schedule.assignedSlots.find((s: AssignedSlotDTO) => s.slotId === input.oldSlotId);
    if (!oldSlot) {
      throw new SlotAssignmentValidationError(
        `Slot '${input.oldSlotId}' is not currently assigned to student '${input.studentId}'.`
      );
    }

    // 7. Find new slot in offering
    const newOfferingSlot = offering.slots.find((s) => s.slotId === input.newSlotId);
    if (!newOfferingSlot) {
      throw new SlotAssignmentValidationError(
        `New slot '${input.newSlotId}' does not exist in offering for course '${input.courseCode}'.`
      );
    }

    // 8. Component type compatibility check
    if (oldSlot.type.toLowerCase() !== newOfferingSlot.type.toLowerCase()) {
      throw new SlotAssignmentValidationError(
        `Cannot change a ${oldSlot.type.toLowerCase()} slot to a ${newOfferingSlot.type.toLowerCase()} slot.`
      );
    }

    // 9. Seat capacity check on new slot
    if (
      newOfferingSlot.remainingCapacity <= 0 ||
      (newOfferingSlot.assignedCount !== undefined &&
        newOfferingSlot.assignedCount >= newOfferingSlot.maxCapacity)
    ) {
      throw new SlotAssignmentCapacityError(
        `Slot '${newOfferingSlot.slotId}' has no remaining capacity (0 seats available).`
      );
    }

    // 10. Clash detection: check new slot against student's existing schedule EXCLUDING the old slot being replaced
    const candidateSlot: AssignedSlotDTO = {
      courseCode: input.courseCode,
      slotId: newOfferingSlot.slotId,
      type: newOfferingSlot.type.toLowerCase() as SlotType,
      day: newOfferingSlot.day as TimetableDay,
      startTime: newOfferingSlot.startTime,
      endTime: newOfferingSlot.endTime,
      room: newOfferingSlot.room,
    };

    const remainingSlots = schedule.assignedSlots.filter((s: AssignedSlotDTO) => s.slotId !== input.oldSlotId);
    for (const existingSlot of remainingSlots as AssignedSlotDTO[]) {
      if (
        existingSlot.day === candidateSlot.day &&
        isTimeOverlapping(
          candidateSlot.startTime,
          candidateSlot.endTime,
          existingSlot.startTime,
          existingSlot.endTime
        )
      ) {
        throw new SlotAssignmentClashError(
          `Slot '${candidateSlot.slotId}' (${candidateSlot.courseCode} ${candidateSlot.day} ${candidateSlot.startTime}-${candidateSlot.endTime}) clashes with existing schedule slot '${existingSlot.slotId}' (${existingSlot.courseCode} ${existingSlot.day} ${existingSlot.startTime}-${existingSlot.endTime}).`
        );
      }
    }

    // 11. Atomic commit
    try {
      const updatedSchedule = await this.repo.commitChangeSlot({
        studentId: input.studentId,
        termId: input.termId,
        courseCode: input.courseCode,
        oldSlotId: input.oldSlotId,
        newSlot: candidateSlot,
      });

      const updatedSlots: AssignedSlotDTO[] = updatedSchedule.assignedSlots.map((s: AssignedSlotDTO) => ({
        courseCode: s.courseCode,
        slotId: s.slotId,
        type: s.type.toLowerCase() as SlotType,
        day: s.day as TimetableDay,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
      }));

      return {
        scheduleId: String((updatedSchedule as unknown as { _id?: unknown })._id ?? ""),
        studentId: updatedSchedule.studentId,
        termId: updatedSchedule.term.toString(),
        courseCode: input.courseCode,
        oldSlotId: input.oldSlotId,
        newSlot: candidateSlot,
        assignedSlots: updatedSlots,
        totalCreditHours: updatedSchedule.totalCreditHours,
        scheduleStatus: updatedSchedule.status as ScheduleStatus,
        version: updatedSchedule.version,
      };
    } catch (err) {
      if (err instanceof SlotReservationConflictError) {
        throw new SlotAssignmentCapacityError(err.message);
      }
      throw err;
    }
  }

  /**
   * Removes an assigned lecture, tutorial or lab slot from an advising student's schedule (Requirement 78).
   * Validates staff authorization, active advising student, advising deadline,
   * ensures slot exists in student's schedule, and atomically returns the seat to the course offering.
   */
  async removeAssignedSlot(
    actor: IUserDocument | null,
    input: RemoveAssignedSlotInput
  ): Promise<RemoveAssignedSlotResult> {
    // 1. Authorization
    this.authorizeStaff(actor);

    // 2. Student validation
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentValidationError(`Student '${input.studentId}' was not found.`);
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentValidationError(
        `Student '${input.studentId}' is not an advising student.`
      );
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentValidationError(
        `Cannot change schedule for inactive student '${input.studentId}'.`
      );
    }

    // 3. Term and advising deadline check
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentValidationError(`Academic term '${input.termId}' was not found.`);
    }
    if (term.advisingDeadline && isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError(
        "Advising deadline has passed for this term. Schedule modifications are closed."
      );
    }

    // 4. Fetch student's current schedule
    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule) {
      throw new SlotAssignmentValidationError(
        `No schedule exists for student '${input.studentId}' in term '${input.termId}'.`
      );
    }

    // 5. Ensure the slot is currently assigned to this student
    const assignedSlot = schedule.assignedSlots.find(
      (s: AssignedSlotDTO) => s.slotId === input.slotId
    );
    if (!assignedSlot) {
      throw new SlotAssignmentValidationError(
        `Slot '${input.slotId}' is not currently assigned to student '${input.studentId}'.`
      );
    }

    // 6. Commit atomic removal
    try {
      const updatedSchedule = await this.repo.commitRemoveSlot({
        studentId: input.studentId,
        termId: input.termId,
        courseCode: input.courseCode,
        slotId: input.slotId,
      });

      const updatedSlots: AssignedSlotDTO[] = updatedSchedule.assignedSlots.map((s: AssignedSlotDTO) => ({
        courseCode: s.courseCode,
        slotId: s.slotId,
        type: s.type.toLowerCase() as SlotType,
        day: s.day as TimetableDay,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
      }));

      return {
        scheduleId: String((updatedSchedule as unknown as { _id?: unknown })._id ?? ""),
        studentId: updatedSchedule.studentId,
        termId: updatedSchedule.term.toString(),
        courseCode: input.courseCode,
        removedSlotId: input.slotId,
        assignedSlots: updatedSlots,
        totalCreditHours: updatedSchedule.totalCreditHours,
        scheduleStatus: updatedSchedule.status as ScheduleStatus,
        version: updatedSchedule.version,
      };
    } catch (err) {
      if (err instanceof SlotReservationConflictError) {
        throw new SlotAssignmentCapacityError(err.message);
      }
      throw err;
    }
  }

  /**
   * Requirement 80: Mark a completed and valid advising schedule as Ready for Student Review.
   * Checks that:
   * 1. Actor is authorized staff (Advisor or Coordinator).
   * 2. Target student is active advising student.
   * 3. Advising deadline has not passed.
   * 4. Schedule exists and has assigned slots.
   * 5. Every course in the schedule has all required components assigned according to published offerings.
   * 6. No component has multiple slots.
   * 7. No timetable clashes exist between any assigned slots.
   * 8. Atomically sets schedule status to "readyForStudentReview", valid to true, and user workflow status.
   */
  async markReadyForReview(
    actor: IUserDocument | null,
    input: MarkReadyForReviewInput
  ): Promise<MarkReadyForReviewResult> {
    this.authorizeStaff(actor);

    // 1. Validate student
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentNotFoundError(`Student '${input.studentId}' was not found`);
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentValidationError("Student account is not active");
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentStudentRoleError("Ready for review applies only to advising students");
    }

    // 2. Validate academic term and advising deadline
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentNotFoundError(`Academic term '${input.termId}' was not found`);
    }
    if (isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError();
    }

    // 3. Validate schedule exists
    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule) {
      throw new SlotAssignmentNotFoundError(
        `Schedule for student '${input.studentId}' in term '${input.termId}' was not found`
      );
    }

    if (schedule.status === "processed") {
      throw new SlotAssignmentValidationError(
        "Cannot mark processed schedule as ready for review. Reopen it first if changes are needed."
      );
    }

    const assignedSlots = schedule.assignedSlots || [];
    if (assignedSlots.length === 0) {
      throw new SlotAssignmentValidationError(
        "Cannot mark an empty schedule as ready for student review. Assign required course slots first."
      );
    }

    // 4. Validate component completeness for every course
    const distinctCourseCodes = [...new Set([
      ...selectedCourseCodes(schedule.selectedCourses),
      ...assignedSlots.map((s) => s.courseCode),
    ])].sort();

    for (const courseCode of distinctCourseCodes) {
      const offering = await this.repo.findCourseOffering(input.termId, courseCode);
      if (!offering || !offering.isPublished) {
        throw new SlotAssignmentValidationError(
          `No published course offering found for course '${courseCode}' in this term.`
        );
      }

      const publishedSlotTypes = [...new Set(offering.slots.map((s) => s.type.toLowerCase()))];
      const courseAssignedSlots = assignedSlots.filter((s) => s.courseCode === courseCode);
      if (courseAssignedSlots.length === 0) {
        throw new SlotAssignmentValidationError(
          `Cannot mark schedule as ready for review: ${courseCode} has no assigned meeting slots.`
        );
      }
      const assignedSlotTypes = courseAssignedSlots.map((s) => s.type.toLowerCase());

      for (const requiredType of publishedSlotTypes) {
        const count = assignedSlotTypes.filter((t) => t === requiredType).length;
        if (count === 0) {
          throw new SlotAssignmentValidationError(
            `Cannot mark schedule as ready for review: ${courseCode} is missing its required ${requiredType} slot.`
          );
        }
        if (count > 1) {
          throw new SlotAssignmentValidationError(
            `Cannot mark schedule as ready for review: multiple ${requiredType} slots assigned for ${courseCode}.`
          );
        }
      }

      for (const slot of courseAssignedSlots) {
        const canonicalSlot = offering.slots.find((cand) => cand.slotId === slot.slotId);
        if (!canonicalSlot) {
          throw new SlotAssignmentValidationError(
            `Assigned slot ${slot.slotId} is no longer available in the published offering for ${courseCode}.`
          );
        }
      }
    }

    // 5. Timetable clash detection among all assigned slots
    for (let i = 0; i < assignedSlots.length; i++) {
      for (let j = i + 1; j < assignedSlots.length; j++) {
        const slotA = assignedSlots[i];
        const slotB = assignedSlots[j];

        if (slotA.day === slotB.day) {
          if (isTimeOverlapping(slotA.startTime, slotA.endTime, slotB.startTime, slotB.endTime)) {
            throw new SlotAssignmentClashError(
              `Cannot mark schedule as ready for review due to timetable clash between ${slotA.courseCode} (${slotA.type}) and ${slotB.courseCode} (${slotB.type}) on ${slotA.day} at ${slotA.startTime}–${slotA.endTime}.`
            );
          }
        }
      }
    }

    // 6. Canonical credit hours calculation
    const courseDocs = await this.repo.findCoursesByCodes(distinctCourseCodes);
    const totalCreditHours = courseDocs.reduce(
      (sum, c) => sum + (typeof c.creditHours === "number" ? c.creditHours : 0),
      0
    );

    // 7. Commit atomic update
    const result = await this.repo.commitMarkReadyForReview({
      studentId: input.studentId,
      termId: input.termId,
      totalCreditHours,
    });

    return result;
  }

  /**
   * Requirement 81: Process a valid advising schedule.
   * Processing finalizes the schedule. It is blocked while any slot-change request
   * is Pending or while a required approval or payment choice remains unresolved.
   */
  async processSchedule(
    actor: IUserDocument | null,
    input: ProcessScheduleInput
  ): Promise<ProcessScheduleResult> {
    this.authorizeStaff(actor);

    // 1. Validate student
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentNotFoundError(`Student '${input.studentId}' was not found`);
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentValidationError("Student account is not active");
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentStudentRoleError("Processing applies only to advising students");
    }

    // 2. Validate academic term and advising deadline
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentNotFoundError(`Academic term '${input.termId}' was not found`);
    }
    if (isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError();
    }

    // 3. Validate schedule exists and state
    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule) {
      throw new SlotAssignmentNotFoundError(
        `Schedule for student '${input.studentId}' in term '${input.termId}' was not found`
      );
    }

    if (schedule.status === "processed") {
      throw new SlotAssignmentValidationError("Schedule is already processed.");
    }

    const assignedSlots = schedule.assignedSlots || [];
    if (assignedSlots.length === 0) {
      throw new SlotAssignmentValidationError(
        "Cannot process an empty schedule. Assign required course slots first."
      );
    }

    // 4. Validate blocking requests (Requirement 81 core constraint)
    const blocking = await this.repo.findBlockingRequests(input.studentId, input.termId);
    if (blocking.pendingSlotChangesCount > 0) {
      throw new SlotAssignmentValidationError(
        `Cannot process schedule while ${blocking.pendingSlotChangesCount} slot-change request(s) remain pending.`
      );
    }
    if (blocking.unresolvedExtraHoursCount > 0) {
      throw new SlotAssignmentValidationError(
        `Cannot process schedule while ${blocking.unresolvedExtraHoursCount} extra-hours request(s) or payment choices remain unresolved.`
      );
    }

    // 5. Validate component completeness for every course
    const distinctCourseCodes = [...new Set([
      ...selectedCourseCodes(schedule.selectedCourses),
      ...assignedSlots.map((s) => s.courseCode),
    ])].sort();

    for (const courseCode of distinctCourseCodes) {
      const offering = await this.repo.findCourseOffering(input.termId, courseCode);
      if (!offering || !offering.isPublished) {
        throw new SlotAssignmentValidationError(
          `No published course offering found for course '${courseCode}' in this term.`
        );
      }

      const publishedSlotTypes = [...new Set(offering.slots.map((s) => s.type.toLowerCase()))];
      const courseAssignedSlots = assignedSlots.filter((s) => s.courseCode === courseCode);
      if (courseAssignedSlots.length === 0) {
        throw new SlotAssignmentValidationError(
          `Cannot process schedule: ${courseCode} has no assigned meeting slots.`
        );
      }
      const assignedSlotTypes = courseAssignedSlots.map((s) => s.type.toLowerCase());

      for (const requiredType of publishedSlotTypes) {
        const count = assignedSlotTypes.filter((t) => t === requiredType).length;
        if (count === 0) {
          throw new SlotAssignmentValidationError(
            `Cannot process schedule: ${courseCode} is missing its required ${requiredType} slot.`
          );
        }
        if (count > 1) {
          throw new SlotAssignmentValidationError(
            `Cannot process schedule: multiple ${requiredType} slots assigned for ${courseCode}.`
          );
        }
      }

      for (const slot of courseAssignedSlots) {
        const canonicalSlot = offering.slots.find((cand) => cand.slotId === slot.slotId);
        if (!canonicalSlot) {
          throw new SlotAssignmentValidationError(
            `Assigned slot ${slot.slotId} is no longer available in the published offering for ${courseCode}.`
          );
        }
      }
    }

    // 6. Timetable clash detection among all assigned slots
    for (let i = 0; i < assignedSlots.length; i++) {
      for (let j = i + 1; j < assignedSlots.length; j++) {
        const slotA = assignedSlots[i];
        const slotB = assignedSlots[j];

        if (slotA.day === slotB.day) {
          if (isTimeOverlapping(slotA.startTime, slotA.endTime, slotB.startTime, slotB.endTime)) {
            throw new SlotAssignmentClashError(
              `Cannot process schedule due to timetable clash between ${slotA.courseCode} (${slotA.type}) and ${slotB.courseCode} (${slotB.type}) on ${slotA.day} at ${slotA.startTime}–${slotA.endTime}.`
            );
          }
        }
      }
    }

    // 7. Canonical credit hours calculation
    const courseDocs = await this.repo.findCoursesByCodes(distinctCourseCodes);
    const totalCreditHours = courseDocs.reduce(
      (sum, c) => sum + (typeof c.creditHours === "number" ? c.creditHours : 0),
      0
    );

    // 8. Commit atomic update
    const result = await this.repo.commitProcessSchedule({
      studentId: input.studentId,
      termId: input.termId,
      totalCreditHours,
      // Requirement 123: the staff member is recorded in the schedule activity history.
      staff: toScheduleActivityStaff(actor),
    });

    return result;
  }

  /**
   * Requirement 82: Reopen a processed advising schedule and provide a reason.
   * Reopening returns the schedule to Reopened/Draft status and hides it from the student
   * until it is completed, validated and marked Ready for Student Review again.
   * A reason is required.
   */
  async reopenSchedule(
    actor: IUserDocument | null,
    input: ReopenScheduleInput
  ): Promise<ReopenScheduleResult> {
    this.authorizeStaff(actor);

    // 1. Validate student
    const student = await this.repo.findStudent(input.studentId);
    if (!student) {
      throw new SlotAssignmentNotFoundError(`Student '${input.studentId}' was not found`);
    }
    if (student.accountStatus !== "active") {
      throw new SlotAssignmentValidationError("Student account is not active");
    }
    if (student.role !== "advisingStudent") {
      throw new SlotAssignmentStudentRoleError("Reopening applies only to advising students");
    }

    // 2. Validate academic term and advising deadline
    const term = await this.repo.findTerm(input.termId);
    if (!term) {
      throw new SlotAssignmentNotFoundError(`Academic term '${input.termId}' was not found`);
    }
    if (isDeadlinePassed(term.advisingDeadline)) {
      throw new SlotAssignmentDeadlineError();
    }

    // 3. Validate required reason
    const trimmedReason = input.reason?.trim();
    if (!trimmedReason) {
      throw new SlotAssignmentValidationError("A reason for reopening the schedule is required.");
    }

    // 4. Validate schedule exists and is currently in "processed" status
    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule) {
      throw new SlotAssignmentNotFoundError(
        `Schedule for student '${input.studentId}' in term '${input.termId}' was not found`
      );
    }

    if (schedule.status !== "processed") {
      throw new SlotAssignmentValidationError(
        `Only processed schedules can be reopened. Current schedule status is '${schedule.status}'.`
      );
    }

    // 5. Commit atomic reopen
    const actorId = actor?._id ? String(actor._id) : undefined;
    const result = await this.repo.commitReopenSchedule({
      studentId: input.studentId,
      termId: input.termId,
      reason: trimmedReason,
      actorId,
      // Requirement 123: the staff member is recorded in the schedule activity history.
      staff: toScheduleActivityStaff(actor),
    });

    return result;
  }
}

export const scheduleSlotAssignmentService = new ScheduleSlotAssignmentService();
