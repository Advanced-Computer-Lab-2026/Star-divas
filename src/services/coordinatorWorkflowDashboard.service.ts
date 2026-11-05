import "server-only";
import { findStudentDirectoryRecords } from "@/repositories/student-directory.repository";
import { mapStudentDirectoryRecords } from "@/services/student-directory.service";
import { studentDirectoryQuerySchema } from "@/validators/student-directory.validator";
import { buildCoordinatorWorkflowDashboard } from "@/utils/coordinatorWorkflowDashboard.utils";

export async function getCoordinatorWorkflowDashboard() {
  const filters = studentDirectoryQuerySchema.parse({});
  const records = await findStudentDirectoryRecords(filters);
  const students = mapStudentDirectoryRecords(records, filters);
  const workflowStudents = students.filter(
    (student): student is typeof student & {
      studentType: "normalStudent" | "advisingStudent";
    } => student.studentType === "normalStudent" || student.studentType === "advisingStudent",
  );
  return buildCoordinatorWorkflowDashboard(records, workflowStudents);
}
