import "server-only";
import { connectToDatabase } from "@/lib/db";
import {
  ExtraHoursRequestModel,
  ScheduleModel,
  SlotChangeRequestModel,
  SwapRequestModel,
} from "@/models/StudentWorkflow";
import MandatoryCourseRemovalRequest from "@/models/MandatoryCourseRemovalRequest";
import Term from "@/models/Term";
import { User } from "@/models/User";
import type { StudentDirectoryQuery } from "@/validators/student-directory.validator";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findStudentDirectoryRecords(filters: StudentDirectoryQuery) {
  await connectToDatabase();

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
    ? await User.find({ _id: { $in: advisorIds } }).select("fullName email").lean()
    : [];
  const advisorById = new Map(advisors.map((advisor) => [String(advisor._id), advisor]));
  const studentsWithAdvisor = students.map((student) => {
    const advisor = student.assignedAdvisorId ? advisorById.get(String(student.assignedAdvisorId)) : undefined;
    return {
      ...student,
      assignedAdvisorName: advisor?.fullName ?? null,
      assignedAdvisorEmail: advisor?.email ?? null,
    };
  });
  if (!studentIds.length) return { students: studentsWithAdvisor, schedules: [], swapRequests: [], slotChangeRequests: [], removalRequests: [], extraHoursRequests: [] };

  const now = new Date();
  const currentTerm = await Term.findOne({ termStart: { $lte: now }, termEnd: { $gte: now } })
    .sort({ termStart: -1 })
    .lean();
  if (!currentTerm) return { students: studentsWithAdvisor, schedules: [], swapRequests: [], slotChangeRequests: [], removalRequests: [], extraHoursRequests: [] };

  const [schedules, swapRequests, slotChangeRequests, removalRequests, extraHoursRequests] = await Promise.all([
    ScheduleModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1 }).lean(),
    SwapRequestModel.find({ requesterStudentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    SlotChangeRequestModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    MandatoryCourseRemovalRequest.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    ExtraHoursRequestModel.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
  ]);

  return {
    students: studentsWithAdvisor,
    schedules,
    swapRequests,
    slotChangeRequests,
    removalRequests,
    extraHoursRequests,
  };
}