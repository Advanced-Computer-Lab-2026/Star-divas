import "server-only";
import { connectToDatabase } from "@/lib/db";
import { Schedule } from "@/models/Schedule";
import MandatoryCourseRemovalRequest from "@/models/MandatoryCourseRemovalRequest";
import { User } from "@/models/User";
import type { StudentDirectoryQuery } from "@/validators/student-directory.validator";
import { getUniversityDate } from "@/utils/schedule.utils";

interface DirectoryRequestRecord {
  _id?: unknown;
  studentId?: string;
  requesterStudentId?: string;
  status: string;
  coordinatorDecision?: string;
  settlementStatus?: string;
  settlementOption?: string | null;
  currentGroup?: number;
  desiredGroups?: number[];
  matchedWithStudentId?: string | null;
  courseCode?: string;
  requestedHours?: number;
  totalCost?: number;
  courses?: Array<{ code?: string }>;
  updatedAt?: Date | null;
  submittedAt?: Date | null;
  resolvedAt?: Date | null;
  completedAt?: Date | null;
  expiresAt?: Date | null;
}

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
    Schedule.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1 }).lean(),
    connection.connection.collection<DirectoryRequestRecord>("schedule_swap_requests").find({ term: currentTerm._id,
      $or: [{ requesterStudentId: { $in: studentIds } }, { status: "completed", matchedWithStudentId: { $in: studentIds } }],
    }).sort({ updatedAt: -1, submittedAt: -1 }).toArray(),
    connection.connection.collection<DirectoryRequestRecord>("slot_change_requests").find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).toArray(),
    MandatoryCourseRemovalRequest.find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).lean(),
    connection.connection.collection<DirectoryRequestRecord>("extra_hours_requests").find({ studentId: { $in: studentIds }, term: currentTerm._id }).sort({ updatedAt: -1, submittedAt: -1 }).toArray(),
    connection.connection.collection("exit_exam_requests").find({ studentId: { $in: studentIds }, term: currentTerm._id, status: "pending" }).toArray(),
    connection.connection.collection("graduation_plans").find({ studentId: { $in: studentIds }, "terms.term": currentTerm._id, status: "submitted" }).toArray(),
  ]);

  return {
    students: studentsWithAdvisor,
    currentTerm,
    schedules,
    swapRequests: swapRequests.map(record => ({ ...record,
      status: record.status === "open" && currentTerm.swapDeadline
        && getUniversityDate(now) > new Date(currentTerm.swapDeadline).toISOString().slice(0, 10) ? "expired" : record.status,
    })),
    slotChangeRequests,
    removalRequests,
    extraHoursRequests,
    exitExamRequests,
    graduationPlans,
  };
}
