import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Course Catalogue",
  description: "Create, view, update, and delete courses in the GUC catalogue.",
};

export default function CourseCatalogueLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
