import { ROLE_HOME_PATHS, type UserRole } from "@/constants";

export interface NavigationLink { label: string; href: string }

export interface NavigationGroup {
  label: string;
  links: NavigationLink[];
}

interface RoleNavigation {
  primaryLinks: NavigationLink[];
  groups: NavigationGroup[];
}

const accountGroup: NavigationGroup = {
  label: "Account",
  links: [
    { label: "My profile", href: "/profile" },
    { label: "Notifications", href: "/notifications" },
  ],
};

const navigationByRole: Record<UserRole, RoleNavigation> = {
  normalStudent: {
    primaryLinks: [{ label: "Schedule", href: "/student/schedule" }],
    groups: [accountGroup],
  },
  advisingStudent: {
    primaryLinks: [
      { label: "Schedule", href: "/student/schedule" },
      { label: "Academic history", href: "/student/academic-history" },
    ],
    groups: [
      {
        label: "Requests",
        links: [
          { label: "Slot-change requests", href: "/student/slot-changes" },
          { label: "Refund requests", href: "/student/financial-reversals" },
          { label: "Exit-exam requests", href: "/student/exit-exams" },
        ],
      },
      {
        label: "Records",
        links: [
          { label: "Transcript", href: "/student/transcript" },
          { label: "Wallet", href: "/student/wallet" },
        ],
      },
      {
        label: "Planning",
        links: [
          { label: "Preferences", href: "/student/preferences" },
          { label: "Graduation plan", href: "/student/graduation-plan" },
        ],
      },
      accountGroup,
    ],
  },
  advisor: {
    primaryLinks: [{ label: "Advising students", href: "/advisor/students" }],
    groups: [
      {
        label: "Requests",
        links: [
          { label: "Slot-change requests", href: "/advising/slot-changes" },
          { label: "Refund requests", href: "/advisor/financial-reversals" },
          { label: "Exit-exam requests", href: "/advisor/exit-exams" },
        ],
      },
      {
        label: "Planning",
        links: [{ label: "Graduation plans", href: "/advisor/graduation-plans" }],
      },
      accountGroup,
    ],
  },
  coordinator: {
    primaryLinks: [
      { label: "Students", href: "/coordinator/students" },
      { label: "Pending work", href: "/coordinator/workflow" },
    ],
    groups: [
      {
        label: "Requests",
        links: [
          { label: "Removal requests", href: "/coordinator/mandatory-removals" },
          { label: "Slot-change requests", href: "/advising/slot-changes" },
          { label: "Extra-hours requests", href: "/coordinator/extra-hours" },
          { label: "Refund requests", href: "/coordinator/financial-reversals" },
          { label: "Exit-exam requests", href: "/coordinator/exit-exams" },
        ],
      },
      {
        label: "Operations",
        links: [
          { label: "Advisors", href: "/coordinator/advisors" },
          { label: "Course offerings", href: "/coordinator/course-offerings" },
          { label: "Schedule templates", href: "/coordinator/schedule-templates" },
        ],
      },
      {
        label: "Records",
        links: [
          { label: "Financial records", href: "/coordinator/financial-records" },
          { label: "Activity history", href: "/coordinator/activity" },
          { label: "Graduation plans", href: "/coordinator/graduation-plans" },
        ],
      },
      accountGroup,
    ],
  },
  administrator: {
    primaryLinks: [
      { label: "Course catalogue", href: "/admin/courses" },
      { label: "Student directory", href: "/admin/students" },
    ],
    groups: [
      {
        label: "Operations",
        links: [
          { label: "Course offerings", href: "/admin/course-offerings" },
          { label: "Terms", href: "/admin/terms" },
        ],
      },
      {
        label: "Records",
        links: [
          { label: "Financial records", href: "/admin/financial-records" },
          { label: "Activity history", href: "/admin/activity" },
        ],
      },
      accountGroup,
    ],
  },
};

const portalLabels: Record<UserRole, string> = {
  normalStudent: "Student portal",
  advisingStudent: "Student portal",
  advisor: "Advising portal",
  coordinator: "Coordinator portal",
  administrator: "Admin portal",
};

/** Global navigation stays role-based when opening individual student pages. */
export function navigationForRole(role: UserRole, pathname: string) {
  void pathname;
  const { primaryLinks, groups } = navigationByRole[role];
  return {
    homeHref: ROLE_HOME_PATHS[role],
    portalLabel: portalLabels[role],
    links: [...primaryLinks, ...groups.flatMap(group => group.links)],
    primaryLinks,
    groups,
  };
}
