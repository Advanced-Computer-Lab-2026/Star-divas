import { ROLE_HOME_PATHS, type UserRole } from "@/constants";

export interface NavigationLink { label: string; href: string }

const linksByRole: Record<UserRole, NavigationLink[]> = {
  normalStudent: [{ label: "Schedule", href: "/student/schedule" }],
  advisingStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Academic History", href: "/student/academic-history" },
    { label: "Transcript", href: "/student/transcript" },
    { label: "Preferences", href: "/student/preferences" },
    { label: "Wallet", href: "/student/wallet" },
  ],
  advisor: [{ label: "Advising students", href: "/advisor/students" }],
  coordinator: [
    { label: "Students", href: "/coordinator/students" },
    { label: "Advisors", href: "/coordinator/advisors" },
    { label: "Schedule Templates", href: "/coordinator/schedule-templates" },
  ],
  administrator: [
    { label: "Course Catalogue", href: "/admin/courses" },
    { label: "Course Offerings", href: "/admin/course-offerings" },
    { label: "Student directory", href: "/coordinator/students" },
    { label: "Terms", href: "/admin/terms" },
  ],
};

const portalLabels: Record<UserRole, string> = {
  normalStudent: "Student Portal", advisingStudent: "Student Portal", advisor: "Advising Portal",
  coordinator: "Coordinator Portal", administrator: "Admin Portal",
};

/** The verified account decides the portal; the path only supplies student context. */
export function navigationForRole(role: UserRole, pathname: string) {
  const studentId = pathname.match(/^\/advising\/students\/([^/]+)(?:\/|$)/)?.[1];
  const contextualLinks = studentId && (role === "advisor" || role === "coordinator") ? [
    { label: "Academic History", href: `/advising/students/${studentId}/academic-history` },
    { label: "Transcript", href: `/advising/students/${studentId}/transcript` },
    { label: "Schedule Workspace", href: `/advising/students/${studentId}/schedule` },
  ] : null;
  return {
    homeHref: ROLE_HOME_PATHS[role],
    portalLabel: portalLabels[role],
    links: [
      ...linksByRole[role],
      ...(contextualLinks ?? []),
      { label: "My profile", href: "/profile" },
      { label: "Notifications", href: "/notifications" },
    ],
  };
}
