import type { Metadata } from "next";
import CoordinatorStudentsPage from "@/app/coordinator/students/page";

export const metadata: Metadata = { title: "Student directory | GUC Advising" };

export default function AdminStudentsPage() {
  return <CoordinatorStudentsPage workspace="administrator" />;
}
