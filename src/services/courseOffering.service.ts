// src/services/courseOffering.service.ts
import { courseOfferingRepository, CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type {
  CourseOfferingDetail,
  CourseOfferingSummary,
  CreateCourseOfferingInput,
  ISlot,
} from "@/types/courseOffering.types";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import {
  validateTimeFormat,
  timeToMinutes as parseTimeToMinutes,
  checkSlotCollisions,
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

  /**
   * Requirement 22: Create a course offering and its slots.
   */
  async createCourseOffering(input: CreateCourseOfferingInput): Promise<CourseOfferingDetail> {
    const normalizedCode = input.courseCode.trim().toUpperCase();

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
    isPublished?: boolean
  ): Promise<CourseOfferingSummary[]> {
    const offerings = await this.repository.findByTerm(termId, { isPublished });
    return offerings.map((doc) => this.toSummary(doc));
  }

  /**
   * Requirement 23: View details and slots of a specific course offering.
   */
  async getOfferingDetails(id: string): Promise<CourseOfferingDetail> {
    const offering = await this.repository.findById(id);
    if (!offering) {
      throw new OfferingNotFoundError(`Course offering with ID '${id}' not found.`);
    }
    return this.toDetail(offering);
  }
}

export const courseOfferingService = new CourseOfferingService();
