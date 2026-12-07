import type { ReactNode } from "react";
import PageShell from "@/components/shared/pageShell";

export default function ProfessorReviewsLayout({ children }: { children: ReactNode }) {
  return <PageShell>{children}</PageShell>;
}
