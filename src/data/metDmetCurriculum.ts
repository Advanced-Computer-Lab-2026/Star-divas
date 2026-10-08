import type { CourseCatalogueItem } from "@/types/course.types";

export type MetDmetCurriculumCourse = Omit<CourseCatalogueItem, "id"> & {
  sourceTotalHours: number | number[];
};

interface CourseOptions {
  majors?: Array<"CS" | "DMET">;
  placements?: Array<{
    major: "CS" | "DMET";
    semester: number;
    semesterEnd?: number;
  }>;
  semesterEnd?: number;
  courseType?: "core" | "elective" | "huma";
  offeringSeasons?: Array<"Winter" | "Spring" | "Summer">;
}

function course(
  code: string,
  title: string,
  lectureHours: number,
  tutorialHours: number,
  labHours: number,
  semester: number,
  prerequisites: string[] = [],
  options: CourseOptions = {},
  sourceTotalHours: number | number[] = lectureHours + tutorialHours + labHours
): MetDmetCurriculumCourse {
  return {
    code,
    title,
    lectureHours,
    tutorialHours,
    labHours,
    totalHours: lectureHours + tutorialHours + labHours,
    sourceTotalHours,
    creditHours: lectureHours + tutorialHours + labHours,
    courseType: options.courseType ?? "core",
    faculty: "MET",
    placements:
      options.placements ??
      (options.majors ?? ["CS", "DMET"]).map((major) => ({
        major,
        semester,
        ...(options.semesterEnd === undefined
          ? {}
          : { semesterEnd: options.semesterEnd }),
      })),
    offeringSeasons: options.offeringSeasons ?? [],
    prerequisites,
  };
}

const languageOptions: CourseOptions = {
  majors: ["CS", "DMET"],
  semesterEnd: 4,
  courseType: "huma",
  offeringSeasons: ["Winter", "Spring", "Summer"],
};

export const MET_DMET_CURRICULUM: MetDmetCurriculumCourse[] = [
  course("CSEN 102", "Introduction to Computer Science", 2, 2, 2, 1),
  course("MATH 103", "Maths", 4, 4, 0, 1),
  course("CHEMp 102", "Chemistry", 0, 0, 2, 1),
  course("CHEMt 102", "Chemistry", 2, 2, 0, 1),
  course("PHYS 101", "Physics", 3, 2, 0, 1),
  course("EDPT 201", "Production Technology", 1, 2, 0, 1),

  course("MATH 203", "Mathematics I", 4, 4, 0, 2, ["MATH 103"]),
  course("PHYS 202", "Physics II", 3, 2, 0, 2, ["PHYS 101"]),
  course("CSEN 202", "Introduction to Computer Programming", 2, 2, 2, 2, ["CSEN 102"]),
  course("ENGD 301", "Engineering Drawing & Design", 1, 2, 0, 2),
  course("ELCT 201", "Digital Logic Design", 2, 2, 0, 2),

  course("MATH 301", "Mathematics III", 4, 4, 0, 3, ["MATH 103", "MATH 203"]),
  course("PHYSp 301", "Physics III (p)", 0, 0, 2, 3),
  course("PHYSt 301", "Physics III (t)", 3, 2, 0, 3, ["PHYS 101", "PHYS 202"]),
  course("ELCT 301", "Electric Circuits I", 2, 2, 2, 3),
  course("CSEN 301", "Data Structures and Algorithms", 2, 2, 2, 3, ["CSEN 102", "CSEN 202"]),

  course("MATH 401", "Mathematics IV Probability and Statistics", 2, 2, 0, 4, ["MATH 103", "MATH 203", "MATH 301"]),
  course("CSEN 403", "Concepts of Programming Languages", 2, 2, 0, 4, ["CSEN 202"]),
  course("CSIS 402", "Computer Organization and System Programming", 2, 2, 0, 4, ["ELCT 201"]),
  course("CSEN 401", "Computer Programming Lab", 2, 0, 2, 4, ["CSEN 202", "CSEN 301"]),
  course("ELCT 401", "Electric Circuits II", 2, 2, 2, 4, ["ELCT 301"]),
  course("COMM 401", "Signal and System Theory", 2, 2, 2, 4, ["MATH 103"]),

  course("MATH 501", "Mathematics V (Discrete Math)", 2, 2, 0, 5),
  course("DMET 501", "Introduction to Media Engineering", 2, 2, 0, 5, ["CSEN 202"]),
  course("CSEN 501", "Data Base I", 2, 2, 2, 5),
  course("CSEN 503", "Introduction to Communication Networks", 2, 2, 0, 5, ["CSEN 301"]),
  course("CSEN 605", "Digital System Design", 2, 2, 0, 5),
  course("CSEN 502", "Theory of Computation", 4, 2, 0, 5, ["CSEN 202"], { majors: ["CS"] }),
  course(
    "DMET 502",
    "Computer Graphics",
    2,
    2,
    2,
    5,
    ["CSEN 202", "CSEN 301"],
    {
      placements: [
        { major: "DMET", semester: 5 },
        { major: "CS", semester: 7 },
      ],
    },
    [0, 6]
  ),

  course("CSEN 601", "Computer System Architecture", 2, 2, 2, 6, ["ELCT 201", "CSIS 402"]),
  course("CSEN 602", "Operating Systems", 2, 2, 0, 6, ["CSEN 301"]),
  course("MNGT 601", "Introduction to Management", 2, 0, 0, 6),
  course("DMET 602", "Network and Media lab", 2, 0, 2, 6, ["CSEN 503"], { majors: ["DMET"] }),
  course("CSEN 603", "Software Engineering", 2, 0, 2, 6, [], { majors: ["CS"] }),
  course("CSEN 604", "Data Bases II", 2, 0, 2, 6, ["CSEN 501"], { majors: ["CS"] }),
  course("DMET 601", "Web Technologies and Usability", 2, 0, 2, 6, ["CSEN 202"], { majors: ["DMET"] }),
  course("DMET 603", "Digital Signal Processing", 2, 2, 0, 6, ["COMM 401"], { majors: ["DMET"] }),

  course("CSEN 701", "Embedded System Architecture", 3, 2, 0, 7),
  course("CSEN 703", "Analysis and Design of Algorithms", 2, 2, 0, 7, [], { majors: ["CS"] }),
  course("CSEN 702", "Microprocessors", 3, 2, 0, 7, ["CSEN 601"], { majors: ["CS"] }),
  course("CSEN 704", "Advanced Computer Lab", 0, 0, 4, 7, [], { majors: ["CS"] }),
  course("DMET 702", "Visualization and Animation", 3, 2, 2, 7, ["CSEN 202", "CSEN 301", "DMET 502"], { majors: ["DMET"] }),
  course("DMET 703", "Video and Audio Technology", 2, 2, 0, 7, ["DMET 603"], { majors: ["DMET"] }),
  course("DMET 704", "Multimedia & Networking", 2, 2, 0, 7, ["CSEN 503"], { majors: ["DMET"] }),
  course("DMET 706", "Advanced Media Lab", 0, 0, 4, 7, [], { majors: ["DMET"] }),

  course("DMET 901", "Computer Vision", 2, 2, 0, 9, ["DMET 502"], { majors: ["DMET"] }),
  course("CSEN 901", "Artificial Intelligence", 2, 2, 0, 9, ["CSEN 301"], { majors: ["CS"] }),
  course("CSEN 903", "Advanced Computer Lab", 0, 0, 4, 9, [], { majors: ["CS"] }),
  course("DMET 902", "Advanced Video Processing", 2, 2, 0, 9, ["DMET 603", "DMET 703"], { majors: ["DMET"] }),
  course("DMET 904", "Advanced Media Lab", 0, 0, 4, 9, [], { majors: ["DMET"] }),

  course("HUMA 1001", "Project Management", 2, 2, 0, 10, [], { courseType: "huma" }),
  course("CSEN 1001", "Computer and Network Security", 2, 2, 0, 10, [], { majors: ["CS"] }),
  course("CSEN 1002", "Advanced Computer Lab", 0, 0, 4, 10, [], { majors: ["CS"] }),
  course("CSEN 1003", "Compiler", 2, 2, 0, 10, ["CSEN 502"], { majors: ["CS"] }),
  course("DMET 1001", "Image Processing", 2, 2, 0, 10, ["DMET 603"], { majors: ["DMET"] }),
  course("DMET 1002", "Advanced Media Lab", 0, 0, 4, 10, [], { majors: ["DMET"] }),
  course("DMET 1003", "Audio and Acoustics", 2, 2, 0, 10, ["DMET 603", "COMM 401"], { majors: ["DMET"] }),

  course("AS 102", "English for Academic Purposes", 0, 2, 0, 1, [], languageOptions, 2),
  course("SM 101", "Scientific Methods", 0, 2, 0, 1, ["AS 102"], languageOptions, 2),
  course("CPS 402", "Communication and Presentation Skills", 0, 2, 0, 1, ["SM 101"], languageOptions, 2),
  course("RPW 401", "Research Paper Writing", 0, 2, 0, 1, ["CPS 402"], languageOptions, 2),
  course("DE 101", "German 1", 0, 4, 0, 1, [], languageOptions, 4),
  course("DE 202", "German 2", 0, 4, 0, 1, ["DE 101"], languageOptions, 4),
  course("DE 303", "German 3", 0, 4, 0, 1, ["DE 202"], languageOptions, 4),
  course("DE 404", "German 4", 0, 4, 0, 1, ["DE 303"], languageOptions, 4),
];
