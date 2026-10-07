import { connectToDatabase } from "@/lib/db";
import { MandatoryCourseRemovalRequest } from "@/models/MandatoryCourseRemovalRequest";

export class MandatoryCourseRemovalRepository {
  async findApprovedCourseCodes(
    studentId: string,
    termId?: string
  ): Promise<string[]> {
    await connectToDatabase();
    const query: Record<string, unknown> = {
      studentId,
      status: "approved",
    };
    if (termId) query.term = termId;

    const requests = await MandatoryCourseRemovalRequest.find(query)
      .select({ courseCode: 1, _id: 0 })
      .lean()
      .exec();

    return requests.map((request) => request.courseCode);
  }
}

export const mandatoryCourseRemovalRepository =
  new MandatoryCourseRemovalRepository();
