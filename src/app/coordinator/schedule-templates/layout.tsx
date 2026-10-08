import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Standard Schedule Templates | GUC Advising",
  description:
    "Coordinator management for normal student standard schedule templates by major, semester and study group.",
};

export default function CoordinatorScheduleTemplatesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
