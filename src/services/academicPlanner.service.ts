import type { IUserDocument } from "@/models/User";
import { courseRepository, type CourseRepository } from "@/repositories/course.repository";
import { gpaScenarioRepository, type GpaScenarioRepository } from "@/repositories/gpaScenario.repository";
import { userRepository, type UserRepository } from "@/repositories/user.repository";
import type { AcademicRoadmapResponse, SavedGpaScenario } from "@/types/academicPlanner.types";
import { buildRoadmap, gpaBasisCourses, projectGpa } from "@/utils/academicPlanner.utils";
import type { SaveGpaScenarioInput } from "@/validators/academicPlanner.validator";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";

export class AcademicPlannerAuthenticationError extends Error {}
export class AcademicPlannerAuthorizationError extends Error {}
export class AcademicPlannerNotFoundError extends Error {}
export class AcademicPlannerConflictError extends Error {}

function authorize(actor: IUserDocument | null, target: IUserDocument | null): { actor: IUserDocument; target: IUserDocument } {
  if (!actor || actor.accountStatus !== "active") throw new AcademicPlannerAuthenticationError("Authentication required");
  if (!target || !["normalStudent", "advisingStudent"].includes(target.role)) {
    throw new AcademicPlannerNotFoundError("Student not found");
  }
  if (actor.role === "normalStudent" || actor.role === "advisingStudent") {
    if (actor.studentId !== target.studentId) {
      throw new AcademicPlannerAuthorizationError("You may access only your own academic planner");
    }
    return { actor, target };
  }
  if (actor.role !== "advisor" || target.role !== "advisingStudent") {
    throw new AcademicPlannerAuthorizationError("Your role cannot access this academic planner");
  }
  if (isRemovedAdvisor(actor)) throw new AcademicPlannerAuthorizationError(REMOVED_ADVISOR_MESSAGE);
  return { actor, target };
}

export class AcademicPlannerService {
  constructor(
    private readonly users: UserRepository = userRepository,
    private readonly courses: CourseRepository = courseRepository,
    private readonly scenarios: GpaScenarioRepository = gpaScenarioRepository,
  ) {}

  private async context(studentId: string, actor: IUserDocument | null) {
    const target = await this.users.findByStudentId(studentId);
    const authorized = authorize(actor, target);
    if (!authorized.target.studentId || !authorized.target.major || !authorized.target.currentSemester || typeof authorized.target.gpa !== "number" || !authorized.target.academicRecord) {
      throw new AcademicPlannerNotFoundError("Student academic record is incomplete");
    }
    const courses = await this.courses.findAll();
    const currentCourses = authorized.target.academicRecord.current.map((code) => {
      const course = courses.find((row) => row.code === code);
      if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new AcademicPlannerNotFoundError(`Catalogue credit hours are missing for ${code}`);
      }
      return { code, title: course.title, creditHours: course.creditHours };
    });
    const basisCourses = gpaBasisCourses(authorized.target.academicRecord.completed, courses);
    return { ...authorized, courses, currentCourses, basisCourses };
  }

  async roadmap(studentId: string, actor: IUserDocument | null): Promise<AcademicRoadmapResponse> {
    const context = await this.context(studentId, actor);
    const graph = buildRoadmap({
      courses: context.courses,
      major: context.target.major!,
      record: context.target.academicRecord!,
    });
    const baselineHours = context.basisCourses.reduce((sum, row) => sum + row.creditHours, 0);
    const baselineWeighted = context.basisCourses.reduce((sum, row) => sum + row.creditHours * row.points, 0);
    return {
      student: {
        studentId: context.target.studentId!, fullName: context.target.fullName,
        major: context.target.major!, currentSemester: context.target.currentSemester!, recordedGpa: context.target.gpa!,
      },
      ...graph,
      simulator: {
        basisCourses: context.basisCourses,
        currentCourses: context.currentCourses,
        nextSemester: Math.min(10, context.target.currentSemester! + 1),
        baselineGpa: baselineHours ? Math.round((baselineWeighted / baselineHours) * 100) / 100 : context.target.gpa!,
        baselineHours,
      },
    };
  }

  async listScenarios(studentId: string, actor: IUserDocument | null): Promise<SavedGpaScenario[]> {
    const context = await this.context(studentId, actor);
    return (await this.scenarios.list(studentId)).map((scenario) => ({
      ...scenario, canDelete: scenario.createdByUserId === String(context.actor!._id),
    }));
  }

  async saveScenario(studentId: string, input: SaveGpaScenarioInput, actor: IUserDocument | null): Promise<SavedGpaScenario[]> {
    const context = await this.context(studentId, actor);
    const expectedCodes = new Set(context.currentCourses.map((course) => course.code));
    if (input.hypotheticalGrades.length !== expectedCodes.size || input.hypotheticalGrades.some((row) => !expectedCodes.has(row.courseCode))) {
      throw new AcademicPlannerConflictError("Choose one grade for every current course");
    }
    const projection = projectGpa({
      basisCourses: context.basisCourses,
      hypotheticalGrades: input.hypotheticalGrades,
      currentCourses: context.currentCourses,
      nextSemester: Math.min(10, context.target.currentSemester! + 1),
    });
    try {
      await this.scenarios.save({
        studentId, createdByUserId: String(context.actor!._id), name: input.name,
        hypotheticalGrades: input.hypotheticalGrades, ...projection,
      });
    } catch (error) {
      if (error instanceof Error && /duplicate key/i.test(error.message)) {
        throw new AcademicPlannerConflictError("A scenario with this name already exists");
      }
      throw error;
    }
    return (await this.scenarios.list(studentId)).map((scenario) => ({
      ...scenario, canDelete: scenario.createdByUserId === String(context.actor!._id),
    }));
  }

  async deleteScenario(studentId: string, scenarioId: string, actor: IUserDocument | null): Promise<SavedGpaScenario[]> {
    const context = await this.context(studentId, actor);
    const deleted = await this.scenarios.deleteOwned(scenarioId, studentId, String(context.actor!._id));
    if (!deleted) throw new AcademicPlannerNotFoundError("Scenario not found or it was saved by another user");
    return (await this.scenarios.list(studentId)).map((scenario) => ({
      ...scenario, canDelete: scenario.createdByUserId === String(context.actor!._id),
    }));
  }
}

export const academicPlannerService = new AcademicPlannerService();

