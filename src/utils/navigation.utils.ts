import { ROLE_HOME_PATHS, type UserRole } from "@/constants";

export interface NavigationLink { label: string; href: string }

const linksByRole: Record<UserRole, NavigationLink[]> = {
  normalStudent: [{ label: "Schedule", href: "/student/schedule" }],
  advisingStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Academic history", href: "/student/academic-history" },
    { label: "Transcript", href: "/student/transcript" },
    { label: "Preferences", href: "/student/preferences" },
    { label: "Wallet", href: "/student/wallet" },
  ],
  advisor: [{ label: "Advising students", href: "/advisor/students" }],
  coordinator: [
    { label: "Students", href: "/coordinator/students" },
    { label: "Pending work", href: "/coordinator/workflow" },
    { label: "Advisors", href: "/coordinator/advisors" },
    { label: "Course offerings", href: "/coordinator/course-offerings" },
    { label: "Schedule templates", href: "/coordinator/schedule-templates" },
    { label: "Financial records", href: "/coordinator/financial-records" },
  ],
  administrator: [
    { label: "Course catalogue", href: "/admin/courses" },
    { label: "Course offerings", href: "/admin/course-offerings" },
    { label: "Student directory", href: "/admin/students" },
    { label: "Terms", href: "/admin/terms" },
    { label: "Financial records", href: "/admin/financial-records" },
  ],
};

const portalLabels: Record<UserRole, string> = {
  normalStudent: "Student portal", advisingStudent: "Student portal", advisor: "Advising portal",
  coordinator: "Coordinator portal", administrator: "Admin portal",
};

/** Global navigation stays role-based when opening individual student pages. */
export function navigationForRole(role: UserRole, pathname: string) {
  void pathname;
  return {
    homeHref: ROLE_HOME_PATHS[role],
    portalLabel: portalLabels[role],
    links: [
      ...linksByRole[role],
      { label: "My profile", href: "/profile" },
      { label: "Notifications", href: "/notifications" },
    ],
  };
}
