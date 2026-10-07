import "server-only";
import { connectToDatabase } from "@/lib/db";
import {
  ExtraHoursRequestModel,
  MandatoryRemovalRequestModel,
  ScheduleModel,
  SlotChangeRequestModel,
  SwapRequestModel,
  TermModel,
} from "@/models/StudentWorkflow";
import { UserModel } from "@/models/User";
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

  const students = await UserModel.find(userQuery).select("fullName email role studentId major currentSemester assignedAdvisorId accountStatus academicStanding workflowUpdatedAt updatedAt").lean();
  const studentIds = students.map((student) => student.studentId).filter((id): id is string => Boolean(id));
  const advisorIds = students.map((student) => student.assignedAdvisorId).filter((id): id is string => Boolean(id));
  const advisors = advisorIds.length
    ? await UserModel.find({ _id: { $in: advisorIds } }).select("fullName email").lean()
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

  const today = new Date().toISOString().slice(0, 10);
  const [currentTerm, schedules, swapRequests, slotChangeRequests, removalRequests, extraHoursRequests] = await Promise.all([
    TermModel.findOne({ termStart: { $lte: today }, termEnd: { $gte: today } }).sort({ termStart: -1 }).lean(),
    ScheduleModel.find({ studentId: { $in: studentIds } }).sort({ updatedAt: -1 }).lean(),
    SwapRequestModel.find({ requesterStudentId: { $in: studentIds } }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    SlotChangeRequestModel.find({ studentId: { $in: studentIds } }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    MandatoryRemovalRequestModel.find({ studentId: { $in: studentIds } }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    ExtraHoursRequestModel.find({ studentId: { $in: studentIds } }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
  ]);

  const currentTermKey = currentTerm ? `${currentTerm.academicYear}:${currentTerm.season}` : null;
  const inCurrentTerm = <T extends { academicYear?: string; season?: string }>(records: T[]) =>
    currentTermKey ? records.filter((record) => `${record.academicYear}:${record.season}` === currentTermKey) : [];

  return {
    students: studentsWithAdvisor,
    schedules: inCurrentTerm(schedules),
    swapRequests: inCurrentTerm(swapRequests),
    slotChangeRequests: inCurrentTerm(slotChangeRequests),
    removalRequests: inCurrentTerm(removalRequests),
    extraHoursRequests: inCurrentTerm(extraHoursRequests),
  };
}