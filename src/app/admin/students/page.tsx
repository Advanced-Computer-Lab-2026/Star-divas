import type { Metadata } from "next";
import StudentDirectoryWorkspace from "@/components/students/studentDirectoryWorkspace";

export const metadata: Metadata = { title: "Student directory | GUC Advising" };

export default function AdminStudentsPage() {
  return <StudentDirectoryWorkspace workspace="administrator" />;
}
