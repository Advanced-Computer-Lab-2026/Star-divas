import { connectToDatabase } from "@/lib/db";
import { Course, type ICourseDocument } from "@/models/Course";

export class CourseRepository {
  async findByCodes(codes: string[]): Promise<ICourseDocument[]> {
    await connectToDatabase();
    const normalizedCodes = [...new Set(codes.map((code) => code.trim()))];
    if (normalizedCodes.length === 0) return [];
    return Course.find({ code: { $in: normalizedCodes } }).exec();
  }

  async findAll(): Promise<ICourseDocument[]> {
    await connectToDatabase();
    return Course.find({}).sort({ code: 1 }).exec();
  }
}

export const courseRepository = new CourseRepository();
