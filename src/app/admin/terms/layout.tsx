import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Academic Terms",
  description: "Create academic terms and manage their registration and advising dates.",
};

export default function AcademicTermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
