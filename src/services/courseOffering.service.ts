// src/services/courseOffering.service.ts
import { courseOfferingRepository, CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type {
  CourseOfferingDetail,
  CourseOfferingSummary,
  CreateCourseOfferingInput,
  UpdateCourseOfferingInput,
  ISlot,
  CourseSlotCapacityDetail,
  CourseSlotsCapacityResponse,
  DuplicateOfferingsInput,
  DuplicateOfferingsResult,
  OfferingDuplicationConflict,
} from "@/types/courseOffering.types";
import type { SlotType } from "@/constants";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { ICourseOffering } from "@/types/courseOffering.types";
import type { IUserDocument } from "@/models/User";
import {
  validateTimeFormat,
  timeToMinutes as parseTimeToMinutes,
  checkSlotCollisions,
  isTimeOverlapping,
} from "@/utils/slot.utils";

export class OfferingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfferingConflictError";
  }
}

export class OfferingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfferingNotFoundError";
  }
}

export class SlotValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotValidationError";
  }
}

export class OfferingUnpublishBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfferingUnpublishBlockedError";
  }
}

export class OfferingDeletionBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfferingDeletionBlockedError";
  }
}

export class OfferingAuthenticationError extends Error {}
export class OfferingAuthorizationError extends Error {}
export class OfferingReferenceError extends Error {}

function assertActive(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") throw new OfferingAuthenticationError("Authentication required");
}

function assertAdministrator(actor: IUserDocument | null): asserts actor is IUserDocument {
  assertActive(actor);
  if (actor.role !== "administrator") throw new OfferingAuthorizationError("Administrator access is required");
}

/**
 * Coordinators build schedule templates from published offerings, so they may
 * read published offerings only; drafts and every write stay administrator-only.
 */
function assertOfferingReader(
  actor: IUserDocument | null,
  publishedOnly: boolean,
): asserts actor is IUserDocument {
  assertActive(actor);
  if (actor.role === "administrator") return;
  if ((actor.role === "coordinator" || actor.role === "advisor") && publishedOnly) return;
  throw new OfferingAuthorizationError(
    actor.role === "coordinator"
      ? "Coordinators can only view published course offerings"
      : "Administrator access is required",
  );
}

const DEFAULT_INSTRUCTORS = [
  "Dr. Slim Abdennadher", "Dr. Haythem Ismail", "Dr. Milad Ghantous",
  "Dr. Amr El-Mougy", "Dr. Mervat Abu-Elkheir", "Dr. Hoda Hosny",
  "Dr. Wassim Alexan", "Eng. Nouran Hassan", "Eng. Karim Soliman", "Eng. Youssef Nabil",
];

/**
 * Service orchestrating business logic and workflows for Course Offerings (Req 22 & 23).
 */
export class CourseOfferingService {
  constructor(private readonly repository: CourseOfferingRepository = courseOfferingRepository) {}

  /**
   * Helper to convert 24h time HH:mm to minutes from midnight.
   */
  private timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(":").map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Helper to format a CourseOffering document into CourseOfferingSummary.
   */
  private toSummary(doc: ICourseOfferingDocument): CourseOfferingSummary {
    const slots = doc.slots || [];
    const totalCapacity = slots.reduce((sum, s) => sum + (s.maxCapacity || 0), 0);
    const totalAssigned = slots.reduce((sum, s) => sum + (s.assignedCount || 0), 0);

    return {
      id: doc._id.toString(),
      _id: doc._id.toString(),
      academicYear: doc.academicYear,
      term: doc.term.toString(),
      season: doc.season,
      courseId: doc.courseId.toString(),
      courseCode: doc.courseCode,
      isPublished: doc.isPublished,
      instructors: doc.instructors,
      eligibleCohorts: doc.eligibleCohorts,
      slots,
      totalSlots: slots.length,
      totalCapacity,
      totalAssigned,
      createdAt: doc.createdAt?.toISOString(),
    };
  }

  /**
   * Helper to format a CourseOffering document into CourseOfferingDetail.
   */
  private toDetail(doc: ICourseOfferingDocument): CourseOfferingDetail {
    const obj = doc.toObject ? doc.toObject() : doc;
    return {
      ...obj,
      id: doc._id.toString(),
      term: doc.term.toString(),
      courseId: doc.courseId.toString(),
      _id: doc._id.toString(),
    };
  }

  /** Authorizes offering writes before the request body is parsed. */
  authorizeOfferingManagement(actor: IUserDocument | null): void {
    assertAdministrator(actor);
  }

  async getInstructorNames(actor: IUserDocument | null): Promise<string[]> {
    assertAdministrator(actor);
    const stored = await this.repository.getDistinctInstructors();
    return [...new Set([...stored, ...DEFAULT_INSTRUCTORS])].sort((left, right) => left.localeCompare(right));
  }

  async duplicateOfferings(
    input: DuplicateOfferingsInput,
    actor: IUserDocument | null,
  ): Promise<DuplicateOfferingsResult> {
    assertAdministrator(actor);
    if (input.sourceTermId === input.targetTermId) {
      throw new OfferingConflictError("Choose two different academic terms.");
    }

    const [sourceTerm, targetTerm] = await Promise.all([
      this.repository.findTermById(input.sourceTermId),
      this.repository.findTermById(input.targetTermId),
    ]);
    if (!sourceTerm || !targetTerm) {
      throw new OfferingReferenceError("The source and target academic terms must exist.");
    }

    const [sourceOfferings, targetOfferings] = await Promise.all([
      this.repository.findByTerm(input.sourceTermId),
      this.repository.findByTerm(input.targetTermId),
    ]);
    const targetCodes = new Set(targetOfferings.map((offering) => offering.courseCode));
    const createdCourseCodes: string[] = [];
    const skippedCourseCodes: string[] = [];

    for (const source of sourceOfferings) {
      if (targetCodes.has(source.courseCode)) {
        skippedCourseCodes.push(source.courseCode);
        continue;
      }

      const slots = source.slots.map((slot) => ({
        slotId: slot.slotId,
        type: slot.type.toLowerCase() as SlotType,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        maxCapacity: slot.maxCapacity,
        assignedCount: 0,
        remainingCapacity: slot.maxCapacity,
      }));

      try {
        await this.repository.create({
          academicYear: targetTerm.academicYear,
          term: targetTerm._id,
          season: targetTerm.season,
          courseId: source.courseId,
          courseCode: source.courseCode,
          isPublished: false,
          instructors: [...source.instructors],
          eligibleCohorts: source.eligibleCohorts.map((cohort) => ({
            major: cohort.major,
            semester: cohort.semester,
          })),
          slots,
        });
        targetCodes.add(source.courseCode);
        createdCourseCodes.push(source.courseCode);
      } catch (error) {
        if (await this.repository.exists(input.targetTermId, source.courseCode)) {
          skippedCourseCodes.push(source.courseCode);
          targetCodes.add(source.courseCode);
          continue;
        }
        throw error;
      }
    }

    const copiedOfferings = await this.repository.findByTerm(input.targetTermId);
    const copiedCodes = new Set(createdCourseCodes);
    const conflicts: OfferingDuplicationConflict[] = [];
    const conflictKeys = new Set<string>();

    for (const offering of copiedOfferings) {
      if (!copiedCodes.has(offering.courseCode)) continue;
      for (const slot of offering.slots) {
        for (const other of copiedOfferings) {
          if (other.courseCode === offering.courseCode) continue;
          for (const otherSlot of other.slots) {
            if (
              slot.day !== otherSlot.day ||
              !isTimeOverlapping(slot.startTime, slot.endTime, otherSlot.startTime, otherSlot.endTime)
            ) {
              continue;
            }

            const overlap = `${slot.startTime}-${slot.endTime}`;
            if (slot.room.trim().toUpperCase() === otherSlot.room.trim().toUpperCase()) {
              const key = ["room", offering.courseCode, slot.slotId, other.courseCode, otherSlot.slotId].sort().join(":");
              if (!conflictKeys.has(key)) {
                conflictKeys.add(key);
                conflicts.push({
                  courseCode: offering.courseCode,
                  otherCourseCode: other.courseCode,
                  kind: "room",
                  day: slot.day,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  message: `${offering.courseCode} and ${other.courseCode} both use room ${slot.room} on ${slot.day} (${overlap}).`,
                });
              }
            }

            const sharedInstructor = offering.instructors.find((instructor) =>
              other.instructors.some((candidate) => candidate.trim().toLowerCase() === instructor.trim().toLowerCase())
            );
            if (sharedInstructor) {
              const key = ["instructor", offering.courseCode, slot.slotId, other.courseCode, otherSlot.slotId].sort().join(":");
              if (!conflictKeys.has(key)) {
                conflictKeys.add(key);
                conflicts.push({
                  courseCode: offering.courseCode,
                  otherCourseCode: other.courseCode,
                  kind: "instructor",
                  day: slot.day,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  message: `${sharedInstructor} is scheduled for ${offering.courseCode} and ${other.courseCode} on ${slot.day} (${overlap}).`,
                });
              }
            }
          }
        }
      }
    }

    return {
      sourceTermId: input.sourceTermId,
      targetTermId: input.targetTermId,
      createdCourseCodes,
      skippedCourseCodes,
      conflicts,
    };
  }

  /**
   * Requirement 22: Create a course offering and its slots.
   */
  async createCourseOffering(input: CreateCourseOfferingInput, actor: IUserDocument | null): Promise<CourseOfferingDetail> {
    assertAdministrator(actor);
    const normalizedCode = input.courseCode.trim().toUpperCase();

    const [term, course] = await Promise.all([
      this.repository.findTermById(input.term),
      this.repository.findCourseById(input.courseId),
    ]);
    if (!term) throw new OfferingReferenceError("The selected academic term does not exist.");
    if (!course) throw new OfferingReferenceError("The selected catalogue course does not exist.");
    if (term.academicYear !== input.academicYear || term.season !== input.season) {
      throw new OfferingReferenceError("Academic year and season must match the selected term.");
    }
    if (course.code !== normalizedCode) {
      throw new OfferingReferenceError("Course code must match the selected catalogue course.");
    }

    // 1. Enforce uniqueness: Only one offering per course per term
    const exists = await this.repository.exists(input.term, normalizedCode);
    if (exists) {
      throw new OfferingConflictError(
        `A course offering for course '${normalizedCode}' already exists in term '${input.term}'.`
      );
    }

    // 2. Validate and process slots
    const seenSlotIds = new Set<string>();
    const preparedSlots: ISlot[] = [];

    for (let i = 0; i < input.slots.length; i++) {
      const slot = input.slots[i];

      // Time format validation
      const startErr = validateTimeFormat(slot.startTime);
      if (startErr) {
        throw new SlotValidationError(
          `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): Invalid startTime - ${startErr}`
        );
      }
      const endErr = validateTimeFormat(slot.endTime);
      if (endErr) {
        throw new SlotValidationError(
          `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): Invalid endTime - ${endErr}`
        );
      }

      // Time order validation: startTime must be strictly before endTime
      const startMin = parseTimeToMinutes(slot.startTime);
      const endMin = parseTimeToMinutes(slot.endTime);
      if (startMin >= endMin) {
        throw new SlotValidationError(
          `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): startTime (${slot.startTime}) must be earlier than endTime (${slot.endTime}).`
        );
      }

      // Collision checks with previously prepared slots in this offering
      const collisionResult = checkSlotCollisions(slot, preparedSlots);
      if (collisionResult.hasConflict) {
        const message =
          collisionResult.groupConflict?.message || collisionResult.roomConflict?.message;
        throw new SlotValidationError(`Slot ${i + 1} conflict: ${message}`);
      }

      // Slot ID auto-generation or formatting
      const slotId = slot.slotId?.trim() || `${normalizedCode}-${slot.type.toUpperCase().slice(0, 3)}-G${slot.groupNumber}`;

      if (seenSlotIds.has(slotId)) {
        throw new SlotValidationError(
          `Duplicate slot identifier '${slotId}' detected within the course offering.`
        );
      }
      seenSlotIds.add(slotId);

      const assignedCount = slot.assignedCount ?? 0;
      if (assignedCount > slot.maxCapacity) {
        throw new SlotValidationError(
          `Slot '${slotId}': assignedCount (${assignedCount}) cannot exceed maxCapacity (${slot.maxCapacity}).`
        );
      }

      const remainingCapacity = slot.maxCapacity - assignedCount;

      preparedSlots.push({
        slotId,
        type: slot.type,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room.trim(),
        maxCapacity: slot.maxCapacity,
        assignedCount,
        remainingCapacity,
      });
    }

    // 3. Create via repository
    const createdOffering = await this.repository.create({
      academicYear: input.academicYear,
      term: input.term,
      season: input.season,
      courseId: input.courseId,
      courseCode: normalizedCode,
      isPublished: input.isPublished ?? false,
      instructors: input.instructors.map((ins) => ins.trim()).filter(Boolean),
      eligibleCohorts: input.eligibleCohorts,
      slots: preparedSlots,
    });

    return this.toDetail(createdOffering);
  }

  /**
   * Requirement 23: View course offerings for an academic term.
   */
  async getOfferingsByTerm(
    termId: string,
    isPublished: boolean | undefined,
    actor: IUserDocument | null,
  ): Promise<CourseOfferingSummary[]> {
    assertOfferingReader(actor, isPublished === true);
    const offerings = await this.repository.findByTerm(termId, { isPublished });
    return offerings.map((doc) => this.toSummary(doc));
  }

  /**
   * Requirement 23: View details and slots of a specific course offering.
   */
  async getOfferingDetails(id: string, actor: IUserDocument | null): Promise<CourseOfferingDetail> {
    assertOfferingReader(actor, true);
    const offering = await this.repository.findById(id);
    if (!offering || (actor.role !== "administrator" && !offering.isPublished)) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }
    return this.toDetail(offering);
  }

  /**
   * Requirement 75: Select a chosen course and view its available lecture, tutorial, and lab slots with remaining capacities.
   */
  async getCourseSlotsWithRemainingCapacity(
    options: {
      offeringId?: string;
      termId?: string;
      courseCode?: string;
      type?: SlotType;
      availableOnly?: boolean;
    },
    actor: IUserDocument | null,
  ): Promise<CourseSlotsCapacityResponse> {
    assertActive(actor);
    const allowedRoles = ["administrator", "coordinator", "advisor"];
    if (!allowedRoles.includes(actor.role)) {
      throw new OfferingAuthorizationError("Only staff members can view course slots with capacity.");
    }

    let offering: ICourseOfferingDocument | null = null;
    if (options.offeringId) {
      offering = await this.repository.findById(options.offeringId);
    } else if (options.termId && options.courseCode) {
      offering = await this.repository.findByTermAndCourse(options.termId, options.courseCode);
    } else {
      throw new SlotValidationError("Either offeringId or both termId and courseCode must be provided.");
    }

    if (!offering) {
      throw new OfferingNotFoundError("Course offering not found.");
    }

    // Staff access rules: coordinators and advisors can only view published offerings
    if (actor.role !== "administrator" && !offering.isPublished) {
      throw new OfferingNotFoundError("Course offering is not published.");
    }

    // Enrich course info from catalogue if available
    const courseDoc = await this.repository.findCourseByCode(offering.courseCode);

    const rawSlots = offering.slots || [];

    // Map each slot to detailed capacity info
    const mappedSlots: CourseSlotCapacityDetail[] = rawSlots.map((s) => {
      const maxCapacity = s.maxCapacity ?? 0;
      const assignedCount = s.assignedCount ?? 0;
      const remainingCapacity = Math.max(0, maxCapacity - assignedCount);
      const hasRemainingCapacity = remainingCapacity > 0;
      const isFull = remainingCapacity <= 0;
      const utilizationPercent =
        maxCapacity > 0 ? Math.min(100, Math.round((assignedCount / maxCapacity) * 100)) : 0;

      return {
        slotId: s.slotId,
        type: s.type,
        groupNumber: s.groupNumber,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        maxCapacity,
        assignedCount,
        remainingCapacity,
        hasRemainingCapacity,
        isFull,
        utilizationPercent,
      };
    });

    // Compute summary stats over all slots of the chosen course
    const totalSlots = mappedSlots.length;
    const totalMaxCapacity = mappedSlots.reduce((sum, s) => sum + s.maxCapacity, 0);
    const totalAssignedCount = mappedSlots.reduce((sum, s) => sum + s.assignedCount, 0);
    const totalRemainingCapacity = mappedSlots.reduce((sum, s) => sum + s.remainingCapacity, 0);
    const lectureSlotCount = mappedSlots.filter((s) => s.type === "lecture").length;
    const tutorialSlotCount = mappedSlots.filter((s) => s.type === "tutorial").length;
    const labSlotCount = mappedSlots.filter((s) => s.type === "lab").length;
    const availableSlotsCount = mappedSlots.filter((s) => s.hasRemainingCapacity).length;
    const fullSlotsCount = mappedSlots.filter((s) => s.isFull).length;

    // Apply filters if requested
    let filteredSlots = mappedSlots;
    if (options.type) {
      filteredSlots = filteredSlots.filter((s) => s.type === options.type);
    }
    if (options.availableOnly) {
      filteredSlots = filteredSlots.filter((s) => s.hasRemainingCapacity);
    }

    return {
      offeringId: offering._id.toString(),
      courseCode: offering.courseCode,
      courseTitle: courseDoc?.title ?? undefined,
      creditHours: courseDoc?.creditHours ?? undefined,
      termId: offering.term.toString(),
      academicYear: offering.academicYear,
      season: offering.season,
      isPublished: offering.isPublished,
      instructors: offering.instructors || [],
      eligibleCohorts: offering.eligibleCohorts || [],
      summary: {
        totalSlots,
        totalMaxCapacity,
        totalAssignedCount,
        totalRemainingCapacity,
        lectureSlotCount,
        tutorialSlotCount,
        labSlotCount,
        availableSlotsCount,
        fullSlotsCount,
      },
      slots: filteredSlots,
      lectures: filteredSlots.filter((s) => s.type === "lecture"),
      tutorials: filteredSlots.filter((s) => s.type === "tutorial"),
      labs: filteredSlots.filter((s) => s.type === "lab"),
    };
  }

  /**
   * Requirement 25: Update a course offering or its lecture, tutorial or lab slots.
   * Requirement 27: Publish or unpublish course offerings for a term.
   */
  async updateCourseOffering(
    id: string,
    input: UpdateCourseOfferingInput,
    actor: IUserDocument | null,
  ): Promise<CourseOfferingDetail> {
    assertAdministrator(actor);
    const offering = await this.repository.findById(id);
    if (!offering) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }
    if (input.academicYear !== undefined || input.season !== undefined) {
      const term = await this.repository.findTermById(offering.term.toString());
      if (!term || (input.academicYear !== undefined && input.academicYear !== term.academicYear) ||
        (input.season !== undefined && input.season !== term.season)) {
        throw new OfferingReferenceError("Academic year and season must match the selected term.");
      }
    }
    if (input.courseCode !== undefined) {
      const course = await this.repository.findCourseById(offering.courseId.toString());
      if (!course || input.courseCode.trim().toUpperCase() !== course.code) {
        throw new OfferingReferenceError("Course code must match the selected catalogue course.");
      }
    }

    // Requirement 27: Unpublishing is blocked when active/processed student schedules depend on it
    if (input.isPublished === false && offering.isPublished === true) {
      const hasAssignedStudents = offering.slots?.some(
        (s) => (s.assignedCount ?? 0) > 0
      );
      if (hasAssignedStudents) {
        throw new OfferingUnpublishBlockedError(
          "Cannot unpublish course offering: active student schedules depend on it."
        );
      }
    }

    // Check courseCode uniqueness if courseCode is being changed
    let targetCode = offering.courseCode;
    if (input.courseCode && input.courseCode.trim()) {
      const normalizedCode = input.courseCode.trim().toUpperCase();
      if (normalizedCode !== offering.courseCode) {
        const exists = await this.repository.findByTermAndCourse(
          offering.term.toString(),
          normalizedCode
        );
        if (exists && exists._id.toString() !== offering._id.toString()) {
          throw new OfferingConflictError(
            `A course offering for course '${normalizedCode}' already exists in term '${offering.term.toString()}'.`
          );
        }
        targetCode = normalizedCode;
      }
    }

    // Requirement 25: Process and validate slot updates if provided
    let preparedSlots: ISlot[] | undefined = undefined;
    if (input.slots !== undefined) {
      // Guard: Ensure existing slots with assigned students cannot be removed
      for (const existingSlot of offering.slots || []) {
        if ((existingSlot.assignedCount ?? 0) > 0) {
          const stillPresent = input.slots.some(
            (s) => s.slotId && s.slotId === existingSlot.slotId
          );
          if (!stillPresent) {
            throw new SlotValidationError(
              `Cannot remove slot '${existingSlot.slotId}': active student schedules depend on it (assigned: ${existingSlot.assignedCount}).`
            );
          }
        }
      }

      const seenSlotIds = new Set<string>();
      preparedSlots = [];

      for (let i = 0; i < input.slots.length; i++) {
        const slot = input.slots[i];

        // Time format validation
        const startErr = validateTimeFormat(slot.startTime);
        if (startErr) {
          throw new SlotValidationError(
            `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): Invalid startTime - ${startErr}`
          );
        }
        const endErr = validateTimeFormat(slot.endTime);
        if (endErr) {
          throw new SlotValidationError(
            `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): Invalid endTime - ${endErr}`
          );
        }

        // Time order validation
        const startMin = parseTimeToMinutes(slot.startTime);
        const endMin = parseTimeToMinutes(slot.endTime);
        if (startMin >= endMin) {
          throw new SlotValidationError(
            `Slot ${i + 1} (${slot.type} Group ${slot.groupNumber}): startTime (${slot.startTime}) must be earlier than endTime (${slot.endTime}).`
          );
        }

        // Timetable & room collision checks against other slots in this update
        const collisionResult = checkSlotCollisions(slot, preparedSlots);
        if (collisionResult.hasConflict) {
          const message =
            collisionResult.groupConflict?.message || collisionResult.roomConflict?.message;
          throw new SlotValidationError(`Slot ${i + 1} conflict: ${message}`);
        }

        // Slot ID resolution
        const slotId =
          slot.slotId?.trim() ||
          `${targetCode}-${slot.type.toUpperCase().slice(0, 3)}-G${slot.groupNumber}`;

        if (seenSlotIds.has(slotId)) {
          throw new SlotValidationError(
            `Duplicate slot identifier '${slotId}' detected within the course offering.`
          );
        }
        seenSlotIds.add(slotId);

        // Find existing slot to preserve and validate assignedCount
        const existingSlot = slot.slotId
          ? offering.slots?.find((s) => s.slotId === slot.slotId)
          : undefined;

        const assignedCount =
          slot.assignedCount !== undefined
            ? slot.assignedCount
            : (existingSlot?.assignedCount ?? 0);

        // Requirement 25 Rule: slot maxCapacity cannot be reduced below assigned-student count
        if (slot.maxCapacity < assignedCount) {
          throw new SlotValidationError(
            `Updating slot '${slotId}': cannot reduce capacity (${slot.maxCapacity}) below assigned students count (${assignedCount}).`
          );
        }

        const remainingCapacity = slot.maxCapacity - assignedCount;

        preparedSlots.push({
          slotId,
          type: slot.type,
          groupNumber: slot.groupNumber,
          day: slot.day,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room.trim().toUpperCase(),
          maxCapacity: slot.maxCapacity,
          assignedCount,
          remainingCapacity,
        });
      }
    }

    // Build update data
    const updateData: Partial<ICourseOffering> = {};
    if (input.academicYear !== undefined) updateData.academicYear = input.academicYear;
    if (input.season !== undefined) updateData.season = input.season;
    if (input.courseCode !== undefined) updateData.courseCode = targetCode;
    if (input.isPublished !== undefined) updateData.isPublished = input.isPublished;
    if (input.instructors !== undefined) {
      updateData.instructors = input.instructors.map((ins) => ins.trim()).filter(Boolean);
    }
    if (input.eligibleCohorts !== undefined) updateData.eligibleCohorts = input.eligibleCohorts;
    if (preparedSlots !== undefined) updateData.slots = preparedSlots;

    const updated = await this.repository.update(id, updateData);
    if (!updated) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }

    return this.toDetail(updated);
  }

  /**
   * Delete a course offering document (Requirement 26).
   * Blocked if any slot has assigned students (assignedCount > 0).
   */
  async deleteCourseOffering(id: string, actor: IUserDocument | null): Promise<void> {
    assertAdministrator(actor);
    const offering = await this.repository.findById(id);
    if (!offering) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }

    const totalAssigned =
      offering.slots?.reduce((sum, s) => sum + (s.assignedCount || 0), 0) ?? 0;
    if (totalAssigned > 0) {
      throw new OfferingDeletionBlockedError(
        `Cannot delete course offering '${offering.courseCode}': ${totalAssigned} student assignment(s) depend on it. Move or remove all student assignments before deleting.`
      );
    }

    const deleted = await this.repository.delete(id);
    if (!deleted) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }
  }

  /**
   * Delete a single slot from a course offering (Requirement 26).
   * Blocked if the slot has assigned students (assignedCount > 0) or if it's the only slot.
   */
  async deleteSlot(offeringId: string, slotId: string, actor: IUserDocument | null): Promise<CourseOfferingDetail> {
    assertAdministrator(actor);
    const offering = await this.repository.findById(offeringId);
    if (!offering) {
      throw new OfferingNotFoundError(`Course offering with ID '${offeringId}' not found.`);
    }

    const targetSlot = offering.slots?.find((s) => s.slotId === slotId);
    if (!targetSlot) {
      throw new SlotValidationError(`Slot with ID '${slotId}' not found in course offering.`);
    }

    if ((targetSlot.assignedCount ?? 0) > 0) {
      throw new OfferingDeletionBlockedError(
        `Cannot delete slot '${slotId}': ${targetSlot.assignedCount} student(s) are assigned to it. Move or remove assigned students before deleting.`
      );
    }

    const remainingSlots = offering.slots?.filter((s) => s.slotId !== slotId) ?? [];
    if (remainingSlots.length === 0) {
      throw new SlotValidationError(
        "Cannot delete slot: course offering must have at least one slot. Delete the entire course offering instead."
      );
    }

    const updated = await this.repository.update(offeringId, { slots: remainingSlots });
    if (!updated) {
      throw new OfferingNotFoundError(`Course offering with ID '${offeringId}' not found.`);
    }

    return this.toDetail(updated);
  }
}

export const courseOfferingService = new CourseOfferingService();
