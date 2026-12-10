import { ROLE_HOME_PATHS, type UserRole } from "@/constants";

/** `group` puts the link in a collapsible drawer section; links without one stay at the top level. */
export interface NavigationLink { label: string; href: string; group?: string }

const linksByRole: Record<UserRole, NavigationLink[]> = {
  normalStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Academic history", href: "/student/academic-history" },
    { label: "Roadmap & GPA lab", href: "/student/academic-planner" },
    { label: "Transcript", href: "/student/transcript" },
    { label: "Switch groups", href: "/student/swaps" },
  ],
  advisingStudent: [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Meet your advisor", href: "/student/advising" },
    { label: "Academic history", href: "/student/academic-history", group: "Academics" },
    { label: "Roadmap & GPA lab", href: "/student/academic-planner", group: "Academics" },
    { label: "Transcript", href: "/student/transcript", group: "Academics" },
    { label: "Preferences", href: "/student/preferences", group: "Academics" },
    { label: "Graduation plan", href: "/student/graduation-plan", group: "Academics" },
    { label: "Slot-change requests", href: "/student/slot-changes", group: "Requests" },
    { label: "Refund requests", href: "/student/financial-reversals", group: "Requests" },
    { label: "Exit-exam requests", href: "/student/exit-exams", group: "Requests" },
    { label: "Wallet", href: "/student/wallet", group: "Payments" },
    { label: "Extra hours", href: "/student/extra-hours", group: "Payments" },
  ],
  advisor: [
    { label: "Advising students", href: "/advisor/students" },
    { label: "Office hours", href: "/advisor/office-hours" },
    { label: "Graduation plans", href: "/advisor/graduation-plans" },
    { label: "Slot-change requests", href: "/advising/slot-changes", group: "Requests" },
    { label: "Refund requests", href: "/advisor/financial-reversals", group: "Requests" },
    { label: "Exit-exam requests", href: "/advisor/exit-exams", group: "Requests" },
    { label: "Extra-hours history", href: "/advising/extra-hours/history" },
  ],
  coordinator: [
    { label: "Students", href: "/coordinator/students" },
    { label: "Pending work", href: "/coordinator/workflow" },
    { label: "Advisors", href: "/coordinator/advisors" },
    { label: "Removal requests", href: "/coordinator/mandatory-removals", group: "Requests" },
    { label: "Slot-change requests", href: "/advising/slot-changes", group: "Requests" },
    { label: "Extra-hours requests", href: "/coordinator/extra-hours", group: "Requests" },
    { label: "Refund requests", href: "/coordinator/financial-reversals", group: "Requests" },
    { label: "Exit-exam requests", href: "/coordinator/exit-exams", group: "Requests" },
    { label: "Course offerings", href: "/coordinator/course-offerings", group: "Planning" },
    { label: "Schedule templates", href: "/coordinator/schedule-templates", group: "Planning" },
    { label: "Graduation plans", href: "/coordinator/graduation-plans", group: "Planning" },
    { label: "Financial records", href: "/coordinator/financial-records", group: "Records" },
    { label: "Extra-hours history", href: "/advising/extra-hours/history", group: "Records" },
    { label: "Activity history", href: "/coordinator/activity", group: "Records" },
  ],
  administrator: [
    { label: "Student directory", href: "/admin/students" },
    { label: "Course catalogue", href: "/admin/courses", group: "Courses" },
    { label: "Course offerings", href: "/admin/course-offerings", group: "Courses" },
    { label: "Terms", href: "/admin/terms", group: "Courses" },
    { label: "Financial records", href: "/admin/financial-records", group: "Records" },
    { label: "Activity history", href: "/admin/activity", group: "Records" },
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
      { label: "Lecture reviews", href: "/professors" },
      { label: "My profile", href: "/profile" },
      { label: "Notifications", href: "/notifications" },
    ],
  };
}
