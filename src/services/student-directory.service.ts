import "server-only";
import { findStudentDirectoryRecords } from "@/repositories/student-directory.repository";
import { deriveStudentWorkflow, type WorkflowEvent } from "@/services/student-workflow";
import type { StudentDirectoryQuery } from "@/validators/student-directory.validator";

type RecordWithStudentId = { studentId?: string; requesterStudentId?: string } & WorkflowEvent;

function groupedByStudent<T extends RecordWithStudentId>(records: T[], getId: (record: T) => string | undefined) {
  return records.reduce<Map<string, T[]>>((groups, record) => {
    const studentId = getId(record);
    if (studentId) groups.set(studentId, [...(groups.get(studentId) ?? []), record]);
    return groups;
  }, new Map());
}

export async function listStudents(filters: StudentDirectoryQuery) {
  const records = await findStudentDirectoryRecords(filters);
  return mapStudentDirectoryRecords(records, filters);
}

export function mapStudentDirectoryRecords(
  records: Awaited<ReturnType<typeof findStudentDirectoryRecords>>,
  filters: StudentDirectoryQuery,
) {
  const schedulesByStudent = groupedByStudent(records.schedules, (record) => record.studentId);
  const swapsByStudent = groupedByStudent(records.swapRequests, (record) => record.requesterStudentId);
  for (const record of records.swapRequests) {
    if (record.status === "completed" && record.matchedWithStudentId && record.matchedWithStudentId !== record.requesterStudentId) {
      const id = record.matchedWithStudentId;
      swapsByStudent.set(id, [...(swapsByStudent.get(id) ?? []), record]);
    }
  }
  const slotChangesByStudent = groupedByStudent(records.slotChangeRequests, (record) => record.studentId);
  const removalsByStudent = groupedByStudent(records.removalRequests, (record) => record.studentId);
  const extraHoursByStudent = groupedByStudent(records.extraHoursRequests, (record) => record.studentId);

  return records.students
    .map((student) => {
      const studentId = student.studentId ?? "";
      const schedule = schedulesByStudent.get(studentId)?.[0];
      const extraHours = (extraHoursByStudent.get(studentId) ?? []).map((request) => ({
        ...request,
        status: request.coordinatorDecision === "pending"
          ? "pending"
          : request.settlementStatus ?? "awaitingPaymentChoice",
      }));
      const workflow = deriveStudentWorkflow({
        studentType: student.role as "normalStudent" | "advisingStudent",
        schedule: schedule ? {
          status: String(schedule.status),
          isValid: Boolean((schedule.validationStatus as { isValid?: boolean } | undefined)?.isValid),
          updatedAt: schedule.updatedAt as Date | undefined,
        } : null,
        swapRequests: swapsByStudent.get(studentId) ?? [],
        slotChangeRequests: slotChangesByStudent.get(studentId) ?? [],
        approvalRequests: [
          ...(removalsByStudent.get(studentId) ?? []),
          ...(extraHoursByStudent.get(studentId) ?? []),
        ],
        extraHoursRequests: extraHours,
      });

      return {
        studentId,
        fullName: student.fullName,
        email: student.email,
        studentType: student.role,
        major: student.major ?? null,
        currentSemester: student.currentSemester ?? null,
        studyGroup: (student as { studyGroup?: number | null }).studyGroup ?? null,
        assignedAdvisorId: student.assignedAdvisorId ? String(student.assignedAdvisorId) : null,
        academicStanding: student.academicStanding ?? null,
        accountStatus: student.accountStatus,
        assignedAdvisorName: student.assignedAdvisorName,
        assignedAdvisorEmail: student.assignedAdvisorEmail,
        assignedAdvisorRemoved: student.assignedAdvisorRemoved,
        academicTerm: records.currentTerm ? { id: String(records.currentTerm._id), academicYear: String(records.currentTerm.academicYear), season: String(records.currentTerm.season) } : null,
        scheduleStatus: schedule ? String(schedule.status) : null,
        pendingRequestTypes: [
          ...((slotChangesByStudent.get(studentId) ?? []).some(request => request.status === "pending") ? ["slotChange"] : []),
          ...((removalsByStudent.get(studentId) ?? []).some(request => request.status === "pending") ? ["mandatoryCourseRemoval"] : []),
          ...((extraHoursByStudent.get(studentId) ?? []).some(request => request.coordinatorDecision === "pending") ? ["extraHours"] : []),
          ...(records.exitExamRequests.some(request => request.studentId === studentId) ? ["exitExam"] : []),
          ...(records.graduationPlans.some(plan => plan.studentId === studentId) ? ["graduationPlan"] : []),
        ],
        workflowStatus: workflow.status,
        blockingStep: workflow.blockingStep,
        lastUpdatedAt: workflow.updatedAt ?? student.workflowUpdatedAt ?? student.updatedAt ?? null,
      };
    })
    .filter((student) => !filters.workflowStatus || student.workflowStatus === filters.workflowStatus)
    .filter((student) => !filters.blockingStep || student.blockingStep?.toLowerCase().includes(filters.blockingStep.toLowerCase()));
}
