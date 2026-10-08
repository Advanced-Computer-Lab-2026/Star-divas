import "server-only";
import { connectToDatabase } from "@/lib/db";
import {
  ExtraHoursRequestModel,
  ScheduleModel,
  SlotChangeRequestModel,
  SwapRequestModel,
} from "@/models/StudentWorkflow";
import MandatoryCourseRemovalRequest from "@/models/MandatoryCourseRemovalRequest";
import { User } from "@/models/User";
import type { StudentDirectoryQuery } from "@/validators/student-directory.validator";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findStudentDirectoryRecords(filters: StudentDirectoryQuery) {
  const connection = await connectToDatabase();

  const userQuery: Record<string, unknown> = {
    role: filters.studentType ? filters.studentType : { $in: ["normalStudent", "advisingStudent"] },
  };
  if (filters.major) userQuery.major = filters.major;
  if (filters.semester) userQuery.currentSemester = filters.semester;
  if (filters.academicStanding) userQuery.academicStanding = filters.academicStanding;
  if (filters.assignedAdvisorId) userQuery.assignedAdvisorId = filters.assignedAdvisorId;
  if (filters.accountStatus) userQuery.accountStatus = filters.accountStatus;
  if (filters.search) {
    const search = new RegExp(escapeRegex(filters.search), "i");
    userQuery.$or = [{ fullName: search }, { email: search }, { studentId: search }];
  }

  const students = await User.find(userQuery).select("fullName email role studentId major currentSemester studyGroup assignedAdvisorId accountStatus academicStanding workflowUpdatedAt updatedAt").lean();
  const studentIds = students.map((student) => student.studentId).filter((id): id is string => Boolean(id));
  const advisorIds = students.flatMap((student) => student.assignedAdvisorId ? [student.assignedAdvisorId] : []);
  const advisors = advisorIds.length
    ? await User.find({ _id: { $in: advisorIds } }).select("fullName email inAdvisingSystem").lean()
    : [];
  const advisorById = new Map(advisors.map((advisor) => [String(advisor._id), advisor]));
  const studentsWithAdvisor = students.map((student) => {
    const advisor = student.assignedAdvisorId ? advisorById.get(String(student.assignedAdvisorId)) : undefined;
    return {
      ...student,
      assignedAdvisorName: advisor?.fullName ?? null,
      assignedAdvisorEmail: advisor?.email ?? null,
      assignedAdvisorRemoved: advisor ? advisor.inAdvisingSystem === false : false,
    };
  });
  if (!studentIds.length) return { students: studentsWithAdvisor, currentTerm: null, schedules: [], swapRequests: [], slotChangeRequests: [], removalRequests: [], extraHoursRequests: [], exitExamRequests: [], graduationPlans: [] };

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const currentTerm = await connection.connection.collection("terms").findOne({ $or: [
    { termStart: { $lte: now }, termEnd: { $gte: now } },
    { termStart: { $lte: today }, termEnd: { $gte: today } },
  ] }, { sort: { termStart: -1 } });
  if (!currentTerm) return { students: studentsWithAdvisor, currentTerm: null, schedules: [], swapRequests: [], slotChangeRequests: [], removalRequests: [], extraHoursRequests: [], exitExamRequests: [], graduationPlans: [] };

  const [schedules, swapRequests, slotChangeRequests, removalRequests, extraHoursRequests, exitExamRequests, graduationPlans] = await Promise.all([
    ScheduleModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1 }).lean(),
    SwapRequestModel.find({ requesterStudentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    SlotChangeRequestModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    MandatoryCourseRemovalRequest.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    ExtraHoursRequestModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    connection.connection.collection("exit_exam_requests").find({ studentId: { $in: studentIds }, term: currentTerm._id, status: "pending" }).toArray(),
    connection.connection.collection("graduation_plans").find({ studentId: { $in: studentIds }, "terms.term": currentTerm._id, status: "submitted" }).toArray(),
  ]);

  return {
    students: studentsWithAdvisor,
    currentTerm,
    schedules,
    swapRequests,
    slotChangeRequests,
    removalRequests,
    extraHoursRequests,
    exitExamRequests,
    graduationPlans,
  };
}
