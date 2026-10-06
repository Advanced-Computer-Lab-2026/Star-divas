import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Course Offerings",
  description: "Manage term course offerings, faculty assignments, and timetable slots.",
};

export default function CourseOfferingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
