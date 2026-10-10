import { courseRepository, type CourseDeleteResult, CourseRepository } from "@/repositories/course.repository";
import type { IUserDocument } from "@/models/User";
import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";
import type { CourseImportResult } from "@/types/courseImport.types";
import { validateCourseCsv } from "@/validators/courseImport.validator";

export class CourseAuthenticationError extends Error {}
export class CourseAuthorizationError extends Error {}
export class CourseConflictError extends Error {}
export class CoursePrerequisiteError extends Error {}
export class CourseImportValidationError extends Error {
  constructor(readonly errors: string[]) {
    super("Correct the CSV row errors before importing.");
  }
}
export class CourseNotFoundError extends Error {}

export class CourseReferencedError extends Error {
  readonly references: string[];

  constructor(references: string[]) {
    super("This course is referenced by existing academic data and cannot be deleted.");
    this.name = "CourseReferencedError";
    this.references = references;
  }
}

function assertAdministrator(
  actor: IUserDocument | null
): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new CourseAuthenticationError("Authentication required");
  }
  if (actor.role !== "administrator") {
    throw new CourseAuthorizationError("Administrator access is required");
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export type CourseRepositoryPort = Pick<
  CourseRepository,
  | "findAll"
  | "findById"
  | "findByCode"
  | "findExistingCodes"
  | "create"
  | "update"
  | "delete"
  | "importMany"
>;

export class CourseService {
  constructor(
    private readonly courses: CourseRepositoryPort = courseRepository
  ) {}

  /** Authorizes catalogue writes before the request body is parsed. */
  authorizeCatalogueManagement(actor: IUserDocument | null): void {
    assertAdministrator(actor);
  }

  async listCourses(actor: IUserDocument | null): Promise<CourseCatalogueItem[]> {
    assertAdministrator(actor);
    return this.courses.findAll();
  }

  async getCourse(
    id: string,
    actor: IUserDocument | null
  ): Promise<CourseCatalogueItem> {
    assertAdministrator(actor);
    const course = await this.courses.findById(id);
    if (!course) throw new CourseNotFoundError("Course not found");
    return course;
  }

  async createCourse(
    input: CourseCatalogueInput,
    actor: IUserDocument | null
  ): Promise<CourseCatalogueItem> {
    assertAdministrator(actor);
    await this.assertCourseCodeAvailable(input.code);
    await this.assertPrerequisitesExist(input);

    try {
      return await this.courses.create(input);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new CourseConflictError(
          `A course with code "${input.code}" already exists`
        );
      }
      throw error;
    }
  }

  async updateCourse(
    id: string,
    input: CourseCatalogueInput,
    actor: IUserDocument | null
  ): Promise<CourseCatalogueItem> {
    assertAdministrator(actor);
    if (!(await this.courses.findById(id))) {
      throw new CourseNotFoundError("Course not found");
    }
    await this.assertCourseCodeAvailable(input.code, id);
    await this.assertPrerequisitesExist(input);

    try {
      const course = await this.courses.update(id, input);
      if (!course) throw new CourseNotFoundError("Course not found");
      return course;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new CourseConflictError(
          `A course with code "${input.code}" already exists`
        );
      }
      throw error;
    }
  }

  async deleteCourse(
    id: string,
    actor: IUserDocument | null
  ): Promise<void> {
    assertAdministrator(actor);
    const result: CourseDeleteResult = await this.courses.delete(id);
    if (result.kind === "not-found") {
      throw new CourseNotFoundError("Course not found");
    }
    if (result.kind === "referenced") {
      throw new CourseReferencedError(result.references);
    }
  }

  async importCsv(
    csv: string,
    actor: IUserDocument | null
  ): Promise<CourseImportResult> {
    assertAdministrator(actor);
    const validation = validateCourseCsv(csv);
    if (validation.errors.length > 0) {
      throw new CourseImportValidationError(validation.errors);
    }

    const importedCodes = new Set(validation.rows.map(row => row.code));
    const prerequisites = [...new Set(validation.rows.flatMap(row => row.prerequisites))];
    const externalPrerequisites = prerequisites.filter(code => !importedCodes.has(code));
    const existing = new Set(await this.courses.findExistingCodes(externalPrerequisites));
    const missing = externalPrerequisites.filter(code => !existing.has(code));
    if (missing.length > 0) {
      const errors = validation.rows.flatMap((row, index) => row.prerequisites
        .filter(code => missing.includes(code))
        .map(code => `Row ${validation.rowNumbers[index]} (${row.code}): prerequisite ${code} is not in the catalogue or this file.`));
      throw new CourseImportValidationError(errors);
    }

    await this.courses.importMany(validation.rows);
    return {
      importedCount: validation.rows.length,
      courses: await this.courses.findAll(),
    };
  }

  private async assertCourseCodeAvailable(
    code: string,
    excludingId?: string
  ): Promise<void> {
    if (await this.courses.findByCode(code, excludingId)) {
      throw new CourseConflictError(
        `A course with code "${code}" already exists`
      );
    }
  }

  private async assertPrerequisitesExist(
    input: CourseCatalogueInput
  ): Promise<void> {
    if (input.prerequisites.length === 0) return;
    const courses = await this.courses.findExistingCodes(input.prerequisites);
    const existingCodes = new Set(courses.map((code) => code.trim()));
    const missingCodes = input.prerequisites.filter(
      (code) => !existingCodes.has(code)
    );
    if (missingCodes.length > 0) {
      throw new CoursePrerequisiteError(
        `Unknown prerequisite course code${missingCodes.length > 1 ? "s" : ""}: ${missingCodes.join(", ")}`
      );
    }
  }
}

export const courseService = new CourseService();
