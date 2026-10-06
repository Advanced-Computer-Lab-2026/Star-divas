import type {
  AdvisorActor, AdvisorSummary, AdvisorTerm, AdvisingStudentDetails, AdvisingStudentPage,
} from "@/types/advisor.types";
import type { AdvisingStudentQuery } from "@/validators/advisor.validator";
import { AdvisorError } from "@/services/advisor.errors";
import type { AdvisorRepositoryPort } from "./advisor.repository";

const coordinator = {
  _id: "100000000000000000000001",
  fullName: "Demo Coordinator",
  email: "coordinator.demo@guc.edu.eg",
  role: "coordinator" as const,
};

const terms: AdvisorTerm[] = [
  { _id: "300000000000000000000001", academicYear: "2026/2027", season: "Winter" },
  { _id: "300000000000000000000002", academicYear: "2026/2027", season: "Spring" },
];

type DemoStudent = AdvisingStudentDetails & {
  termId: string;
  scheduleStatus: string;
  pendingRequestType: string | null;
};

interface DemoEmail {
  _id: string;
  recipientEmail: string;
  recipientName: string;
  added: boolean;
  status: "pending";
  lastError: string;
  createdAt: string;
}

interface DemoState {
  advisors: AdvisorSummary[];
  students: DemoStudent[];
  emails: DemoEmail[];
  nextEmailId: number;
}

declare global {
  var advisorDemoState: DemoState | undefined;
}

function createDemoState(): DemoState {
  const advisors: AdvisorSummary[] = [
    {
      _id: "200000000000000000000001",
      fullName: "Demo Advisor One",
      email: "advisor.one@guc.edu.eg",
      inAdvisingSystem: true,
      accountStatus: "active",
    },
    {
      _id: "200000000000000000000002",
      fullName: "Demo Advisor Two",
      email: "advisor.two@guc.edu.eg",
      inAdvisingSystem: true,
      accountStatus: "active",
    },
    {
      _id: "200000000000000000000003",
      fullName: "Demo Advisor Three",
      email: "advisor.three@guc.edu.eg",
      inAdvisingSystem: false,
      accountStatus: "active",
    },
  ];
  const assignedAt = "2026-09-20T09:00:00.000Z";
  return {
    advisors,
    emails: [],
    nextEmailId: 1,
    students: [
      {
        _id: "400000000000000000000001",
        studentId: "64-00001",
        fullName: "Demo Student One",
        email: "student.one@student.guc.edu.eg",
        major: "CS",
        currentSemester: 7,
        assignedAdvisorId: advisors[0],
        workflowStatus: "draft",
        blockingStep: "advisorReview",
        workflowUpdatedAt: assignedAt,
        advisingReason: "probation",
        accountStatus: "active",
        academicStanding: "probation",
        gpa: 3.8,
        advisorHistory: [{ advisorId: advisors[0], assignedAt, unassignedAt: null }],
        academicRecord: {
          completedHours: 90,
          completed: [{ code: "CSEN 102", grade: "B", academicYear: "2024/2025", season: "Winter" }],
          current: ["CSEN 701"],
          remaining: ["CSEN 901"],
          failed: ["MATH 301"],
          unattended: [],
        },
        termId: terms[0]._id,
        scheduleStatus: "draft",
        pendingRequestType: "slotChange",
      },
      {
        _id: "400000000000000000000002",
        studentId: "64-00002",
        fullName: "Demo Student Two",
        email: "student.two@student.guc.edu.eg",
        major: "DMET",
        currentSemester: 6,
        assignedAdvisorId: advisors[1],
        workflowStatus: "changeRequestPending",
        blockingStep: "coordinatorDecision",
        workflowUpdatedAt: "2026-09-25T11:30:00.000Z",
        advisingReason: "moreThanTwoFailed",
        accountStatus: "active",
        academicStanding: "good",
        gpa: 2.7,
        advisorHistory: [{ advisorId: advisors[1], assignedAt, unassignedAt: null }],
        academicRecord: {
          completedHours: 75,
          completed: [{ code: "DMET 201", grade: "A-", academicYear: "2024/2025", season: "Spring" }],
          current: ["DMET 302"],
          remaining: ["DMET 401"],
          failed: ["MATH 201", "CSEN 202"],
          unattended: ["DMET 204"],
        },
        termId: terms[0]._id,
        scheduleStatus: "readyForStudentReview",
        pendingRequestType: "extraHours",
      },
      {
        _id: "400000000000000000000003",
        studentId: "64-00003",
        fullName: "Demo Student Three",
        email: "student.three@student.guc.edu.eg",
        major: "CS",
        currentSemester: 8,
        assignedAdvisorId: null,
        workflowStatus: "notStarted",
        blockingStep: "advisorAssignment",
        workflowUpdatedAt: null,
        advisingReason: "unattendedCourses",
        accountStatus: "active",
        academicStanding: "good",
        gpa: 2.2,
        advisorHistory: [],
        academicRecord: {
          completedHours: 105,
          completed: [],
          current: [],
          remaining: ["CSEN 901", "CSEN 902"],
          failed: [],
          unattended: ["CSEN 601"],
        },
        termId: terms[1]._id,
        scheduleStatus: "processed",
        pendingRequestType: "graduationPlan",
      },
    ],
  };
}

function getState() {
  globalThis.advisorDemoState ??= createDemoState();
  return globalThis.advisorDemoState;
}

function withoutDemoFilters(student: DemoStudent): AdvisingStudentDetails {
  const { termId, scheduleStatus, pendingRequestType, ...details } = student;
  void termId;
  void scheduleStatus;
  void pendingRequestType;
  return details;
}

function summary(advisor: AdvisorSummary): AdvisorSummary {
  return { ...advisor };
}

export class AdvisorDemoRepository implements AdvisorRepositoryPort {
  async findWorkspaceUser(role: AdvisorActor["role"]) {
    if (role === "coordinator") return coordinator;
    const advisor = getState().advisors.find(item => item.inAdvisingSystem);
    return advisor ? { _id: advisor._id, fullName: advisor.fullName, email: advisor.email } : null;
  }

  async listTerms() {
    return terms.map(term => ({ ...term }));
  }

  async findStudent(studentId: string) {
    const student = getState().students.find(item => item.studentId === studentId);
    if (!student) return null;
    return withoutDemoFilters(student);
  }

  async setMembership(email: string, added: boolean) {
    const state = getState();
    const advisor = state.advisors.find(item => item.email === email);
    if (!advisor) throw new AdvisorError("No existing advisor has this GUC email", 404);
    if (advisor.inAdvisingSystem === added) {
      throw new AdvisorError(added ? "Advisor is already in the advising system" : "Advisor is already outside the advising system", 409);
    }
    advisor.inAdvisingSystem = added;
    const emailId = (state.nextEmailId++).toString(16).padStart(24, "0");
    state.emails.unshift({
      _id: emailId,
      recipientEmail: advisor.email,
      recipientName: advisor.fullName,
      added,
      status: "pending",
      lastError: "Local-only demo: no email was sent.",
      createdAt: new Date().toISOString(),
    });
    return { advisor: summary(advisor), emailId };
  }

  async assignAdvisor(studentId: string, advisorId: string) {
    const state = getState();
    const advisor = state.advisors.find(item =>
      item._id === advisorId && item.inAdvisingSystem && item.accountStatus === "active");
    if (!advisor) throw new AdvisorError("Choose an active advisor in the advising system", 409);
    const student = state.students.find(item => item.studentId === studentId);
    if (!student) throw new AdvisorError("Advising student not found", 404);
    if (student.assignedAdvisorId?._id === advisorId) {
      throw new AdvisorError("Student is already assigned to this advisor", 409);
    }
    const now = new Date().toISOString();
    for (const entry of student.advisorHistory) {
      if (!entry.unassignedAt) entry.unassignedAt = now;
    }
    student.advisorHistory.push({ advisorId: summary(advisor), assignedAt: now, unassignedAt: null });
    student.assignedAdvisorId = summary(advisor);
    return { studentId, advisor: summary(advisor) };
  }

  async listEmails() {
    return getState().emails.map(event => ({ ...event }));
  }

  async claimEmail() {
    return null;
  }

  async finishEmail() {}

  async findAdvisorByEmail(email: string) {
    const advisor = getState().advisors.find(item => item.email === email);
    return advisor ? summary(advisor) : null;
  }

  async listAdvisors() {
    return getState().advisors.map(summary).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async listAdvisingStudents(input: AdvisingStudentQuery): Promise<AdvisingStudentPage> {
    const state = getState();
    const needle = input.search?.toLocaleLowerCase();
    const filtered = state.students.filter(student =>
      (!needle || [student.studentId, student.fullName, student.email].some(value => value.toLocaleLowerCase().includes(needle))) &&
      (!input.advisorId || student.assignedAdvisorId?._id === input.advisorId) &&
      (!input.major || student.major === input.major) &&
      (!input.advisingReason || student.advisingReason === input.advisingReason) &&
      (!input.term || student.termId === input.term) &&
      (!input.scheduleStatus || student.scheduleStatus === input.scheduleStatus) &&
      (!input.pendingRequestType || student.pendingRequestType === input.pendingRequestType))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    const offset = (input.page - 1) * input.pageSize;
    return {
      students: filtered.slice(offset, offset + input.pageSize).map(withoutDemoFilters),
      total: filtered.length,
      page: input.page,
      pageSize: input.pageSize,
    };
  }
}

export const advisorDemoRepository = new AdvisorDemoRepository();
