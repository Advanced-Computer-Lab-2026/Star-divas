import { ROLE_HOME_PATHS, type UserRole } from "@/constants";

export interface NavigationLink { label: string; href: string }

const linksByRole: Record<UserRole, NavigationLink[]> = {
  normalStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Academic history", href: "/student/academic-history" },
    { label: "Transcript", href: "/student/transcript" },
  ],
  advisingStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Slot-change requests", href: "/student/slot-changes" },
    { label: "Academic history", href: "/student/academic-history" },
    { label: "Transcript", href: "/student/transcript" },
    { label: "Preferences", href: "/student/preferences" },
    { label: "Wallet", href: "/student/wallet" },
    { label: "Extra hours", href: "/student/extra-hours" },
    { label: "Refund requests", href: "/student/financial-reversals" },
    { label: "Graduation plan", href: "/student/graduation-plan" },
    { label: "Exit-exam requests", href: "/student/exit-exams" },
  ],
  advisor: [
    { label: "Advising students", href: "/advisor/students" },
    { label: "Slot-change requests", href: "/advising/slot-changes" },
    { label: "Extra-hours history", href: "/advising/extra-hours/history" },
    { label: "Graduation plans", href: "/advisor/graduation-plans" },
    { label: "Refund requests", href: "/advisor/financial-reversals" },
    { label: "Exit-exam requests", href: "/advisor/exit-exams" },
  ],
  coordinator: [
    { label: "Students", href: "/coordinator/students" },
    { label: "Pending work", href: "/coordinator/workflow" },
    { label: "Removal requests", href: "/coordinator/mandatory-removals" },
    { label: "Slot-change requests", href: "/advising/slot-changes" },
    { label: "Extra-hours history", href: "/advising/extra-hours/history" },
    { label: "Advisors", href: "/coordinator/advisors" },
    { label: "Course offerings", href: "/coordinator/course-offerings" },
    { label: "Schedule templates", href: "/coordinator/schedule-templates" },
    { label: "Extra-hours requests", href: "/coordinator/extra-hours" },
    { label: "Financial records", href: "/coordinator/financial-records" },
    { label: "Refund requests", href: "/coordinator/financial-reversals" },
    { label: "Activity history", href: "/coordinator/activity" },
    { label: "Graduation plans", href: "/coordinator/graduation-plans" },
    { label: "Exit-exam requests", href: "/coordinator/exit-exams" },
  ],
  administrator: [
    { label: "Course catalogue", href: "/admin/courses" },
    { label: "Course offerings", href: "/admin/course-offerings" },
    { label: "Student directory", href: "/admin/students" },
    { label: "Terms", href: "/admin/terms" },
    { label: "Financial records", href: "/admin/financial-records" },
    { label: "Activity history", href: "/admin/activity" },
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
