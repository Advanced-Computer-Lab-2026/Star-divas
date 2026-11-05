// src/repositories/courseOffering.repository.ts
import { connectToDatabase } from "@/lib/db";
import { CourseOffering, type ICourseOfferingDocument } from "@/models/CourseOffering";
import type { ICourseOffering } from "@/types/courseOffering.types";
import { Types } from "mongoose";
import { Term } from "@/models/Term";
import { Course } from "@/models/Course";

/**
 * Repository owning all database operations for CourseOfferings.
 */
export class CourseOfferingRepository {
  async findTermById(id: string) {
    await connectToDatabase();
    return Types.ObjectId.isValid(id) ? Term.findById(id).lean().exec() : null;
  }

  async findCourseById(id: string) {
    await connectToDatabase();
    return Types.ObjectId.isValid(id) ? Course.findById(id).select("code").lean().exec() : null;
  }

  async findCourseByCode(courseCode: string) {
    await connectToDatabase();
    return Course.findOne({ code: courseCode.trim() })
      .select("code title creditHours faculty")
      .lean()
      .exec();
  }

  /**
   * Insert a new course offering document into MongoDB.
   */
  async create(data: Partial<ICourseOffering>): Promise<ICourseOfferingDocument> {
    await connectToDatabase();
    const offering = new CourseOffering(data);
    return await offering.save();
  }

  /**
   * Find a single course offering by its MongoDB _id.
   */
  async findById(id: string): Promise<ICourseOfferingDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return await CourseOffering.findById(id).exec();
  }

  /**
   * Find an offering by term and course code (compound unique key).
   */
  async findByTermAndCourse(
    termId: string,
    courseCode: string
  ): Promise<ICourseOfferingDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return null;
    }
    return await CourseOffering.findOne({
      term: new Types.ObjectId(termId),
      courseCode: courseCode.trim(),
    }).exec();
  }

  /**
   * Find all course offerings in a given academic term.
   */
  async findByTerm(
    termId: string,
    filter?: { isPublished?: boolean }
  ): Promise<ICourseOfferingDocument[]> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return [];
    }
    const query: Record<string, unknown> = {
      term: new Types.ObjectId(termId),
    };
    if (filter?.isPublished !== undefined) {
      query.isPublished = filter.isPublished;
    }
    return await CourseOffering.find(query).sort({ courseCode: 1 }).exec();
  }

  /**
   * Check if an offering already exists for a course in a term.
   */
  async exists(termId: string, courseCode: string): Promise<boolean> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return false;
    }
    const count = await CourseOffering.countDocuments({
      term: new Types.ObjectId(termId),
      courseCode: courseCode.trim(),
    }).exec();
    return count > 0;
  }

  /**
   * Update an existing course offering document in MongoDB.
   * Modifies the document and calls save() to trigger the pre-save hook for capacity calculation.
   */
  async update(
    id: string,
    data: Partial<ICourseOffering>
  ): Promise<ICourseOfferingDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const offering = await CourseOffering.findById(id);
    if (!offering) {
      return null;
    }
    Object.assign(offering, data);
    return await offering.save();
  }

  /**
   * Delete a course offering document by ID.
   */
  async delete(id: string): Promise<boolean> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return false;
    }
    const result = await CourseOffering.findByIdAndDelete(id).exec();
    return result !== null;
  }

  /**
   * Find distinct instructor names across all course offerings.
   */
  async getDistinctInstructors(): Promise<string[]> {
    await connectToDatabase();
    const names = await CourseOffering.distinct("instructors").exec();
    return (names as string[])
      .filter((n) => typeof n === "string" && n.trim().length > 0)
      .map((n) => n.trim())
      .sort((a, b) => a.localeCompare(b));
  }
}

export const courseOfferingRepository = new CourseOfferingRepository();
