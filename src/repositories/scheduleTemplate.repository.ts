// src/repositories/scheduleTemplate.repository.ts
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import {
  ScheduleTemplate,
  type IScheduleTemplateDocument,
} from "@/models/ScheduleTemplate";
import { Schedule } from "@/models/Schedule";
import { User } from "@/models/User";
import type { IScheduleTemplate } from "@/types/scheduleTemplate.types";
import type { Major } from "@/constants";

/**
 * Repository owning database operations for Schedule Templates (collection: schedule_templates).
 */
export class ScheduleTemplateRepository {
  /**
   * Insert a new schedule template document into MongoDB.
   */
  async create(data: Partial<IScheduleTemplate>): Promise<IScheduleTemplateDocument> {
    await connectToDatabase();
    const template = new ScheduleTemplate(data);
    return (await template.save()) as unknown as IScheduleTemplateDocument;
  }

  /**
   * Find a single schedule template by its MongoDB _id.
   */
  async findById(id: string): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return (await ScheduleTemplate.findById(id).exec()) as unknown as IScheduleTemplateDocument | null;
  }

  /**
   * Find a template by its compound unique key (term, major, semester, studyGroup).
   */
  async findByGroup(
    termId: string,
    major: Major | string,
    semester: number,
    studyGroup: number
  ): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return null;
    }
    return (await ScheduleTemplate.findOne({
      term: new Types.ObjectId(termId),
      major: major as Major,
      semester,
      studyGroup,
    }).exec()) as unknown as IScheduleTemplateDocument | null;
  }

  /**
   * Check whether a template already exists for the given term, major, semester, and study group.
   */
  async exists(
    termId: string,
    major: Major | string,
    semester: number,
    studyGroup: number
  ): Promise<boolean> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return false;
    }
    const count = await ScheduleTemplate.countDocuments({
      term: new Types.ObjectId(termId),
      major: major as Major,
      semester,
      studyGroup,
    }).exec();
    return count > 0;
  }

  /**
   * Check whether another template already exists for the given term, major, semester, and study group,
   * excluding a specific template by ID (used for update uniqueness validation).
   */
  async existsOther(
    termId: string,
    major: Major | string,
    semester: number,
    studyGroup: number,
    excludeId: string
  ): Promise<boolean> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId) || !Types.ObjectId.isValid(excludeId)) {
      return false;
    }
    const count = await ScheduleTemplate.countDocuments({
      _id: { $ne: new Types.ObjectId(excludeId) },
      term: new Types.ObjectId(termId),
      major: major as Major,
      semester,
      studyGroup,
    }).exec();
    return count > 0;
  }

  /**
   * Update an existing schedule template by its MongoDB _id.
   */
  async update(
    id: string,
    updateData: Partial<IScheduleTemplate>
  ): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return (await ScheduleTemplate.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).exec()) as unknown as IScheduleTemplateDocument | null;
  }

  /**
   * Count normal-student schedules created from a template's cohort. Schedules do not reference
   * templates directly, so the cohort is matched by term, study group, and the student's major/semester.
   */
  async countSchedulesForCohort(
    termId: string,
    major: Major | string,
    semester: number,
    studyGroup: number
  ): Promise<number> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return 0;
    }
    const studentIds = await User.distinct("studentId", {
      role: "normalStudent",
      major: major as Major,
      currentSemester: semester,
    }).exec();
    if (studentIds.length === 0) {
      return 0;
    }
    return Schedule.countDocuments({
      term: new Types.ObjectId(termId),
      studentType: "normalStudent",
      studyGroup,
      studentId: { $in: studentIds },
    }).exec();
  }

  /**
   * Delete a schedule template by its MongoDB _id.
   */
  async delete(id: string): Promise<IScheduleTemplateDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return (await ScheduleTemplate.findByIdAndDelete(id).exec()) as unknown as IScheduleTemplateDocument | null;
  }

  /**
   * Find all schedule templates matching the given optional term and cohort filters.
   * If term is omitted or "all", templates across all terms are returned.
   */
  async findAll(
    filters?: { term?: string; major?: Major | string; semester?: number; studyGroup?: number }
  ): Promise<IScheduleTemplateDocument[]> {
    await connectToDatabase();
    const query: Record<string, unknown> = {};

    if (filters?.term && filters.term !== "all" && Types.ObjectId.isValid(filters.term)) {
      query.term = new Types.ObjectId(filters.term);
    }
    if (filters?.major) {
      query.major = filters.major as Major;
    }
    if (filters?.semester !== undefined) {
      query.semester = filters.semester;
    }
    if (filters?.studyGroup !== undefined) {
      query.studyGroup = filters.studyGroup;
    }

    const docs = await ScheduleTemplate.find(query)
      .sort({ academicYear: -1, season: 1, semester: 1, studyGroup: 1 })
      .exec();

    return docs as unknown as IScheduleTemplateDocument[];
  }

  /**
   * Find all schedule templates matching the given term and optional cohort filters.
   */
  async findByTerm(
    termId: string,
    filters?: { major?: Major | string; semester?: number; studyGroup?: number }
  ): Promise<IScheduleTemplateDocument[]> {
    if (!termId || termId === "all") {
      return this.findAll(filters);
    }
    return this.findAll({ term: termId, ...filters });
  }
}

export const scheduleTemplateRepository = new ScheduleTemplateRepository();
