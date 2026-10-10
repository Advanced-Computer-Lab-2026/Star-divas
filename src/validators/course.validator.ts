import { z } from "zod";
import {
  COURSE_OFFERING_SEASONS,
  COURSE_TYPES,
  FACULTIES,
  MAJORS,
} from "@/constants";

const courseCodeSchema = z.string().trim().min(1).max(40);

const coursePlacementSchema = z.object({
  major: z.enum(MAJORS),
  semester: z.number().int().min(1).max(10),
  semesterEnd: z.number().int().min(1).max(10).optional(),
});

export const courseCatalogueSchema = z
  .object({
    code: courseCodeSchema,
    title: z.string().trim().min(1).max(200),
    lectureHours: z.number().finite().min(0),
    tutorialHours: z.number().finite().min(0),
    labHours: z.number().finite().min(0),
    creditHours: z.number().finite().positive(),
    courseType: z.enum(COURSE_TYPES),
    faculty: z.enum(FACULTIES),
    placements: z.array(coursePlacementSchema).min(1),
    offeringSeasons: z
      .array(z.enum(COURSE_OFFERING_SEASONS))
      .min(1, "Select at least one offering season."),
    prerequisites: z.array(courseCodeSchema),
  })
  .superRefine((course, context) => {
    const calculatedHours =
      course.lectureHours + course.tutorialHours + course.labHours;
    if (course.creditHours !== calculatedHours) {
      context.addIssue({
        code: "custom",
        path: ["creditHours"],
        message: "Credit hours must equal the total lecture, tutorial, and lab hours",
      });
    }
    course.placements.forEach((placement, index) => {
      if (
        placement.semesterEnd !== undefined &&
        placement.semesterEnd < placement.semester
      ) {
        context.addIssue({
          code: "custom",
          path: ["placements", index, "semesterEnd"],
          message: "The end semester must not precede the start semester",
        });
      }
    });

    if (new Set(course.placements.map(({ major }) => major)).size !== course.placements.length) {
      context.addIssue({
        code: "custom",
        path: ["placements"],
        message: "Use one recommended semester per major",
      });
    }

    if (new Set(course.offeringSeasons).size !== course.offeringSeasons.length) {
      context.addIssue({
        code: "custom",
        path: ["offeringSeasons"],
        message: "Offering seasons must be unique",
      });
    }

    if (new Set(course.prerequisites).size !== course.prerequisites.length) {
      context.addIssue({
        code: "custom",
        path: ["prerequisites"],
        message: "Prerequisites must be unique",
      });
    }

    if (course.prerequisites.includes(course.code)) {
      context.addIssue({
        code: "custom",
        path: ["prerequisites"],
        message: "A course cannot be its own prerequisite",
      });
    }
  });

export const courseIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Course ID must be a valid ObjectId"),
});

export type CourseCatalogueInput = z.infer<typeof courseCatalogueSchema>;
