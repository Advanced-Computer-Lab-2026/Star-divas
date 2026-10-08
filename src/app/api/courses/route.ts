import { NextResponse } from "next/server";
import { courseRepository } from "@/repositories/course.repository";

export const runtime = "nodejs";

const FALLBACK_CURRICULUM_COURSES = [
  { id: "6701a2b3c4d5e6f7a8b9c001", code: "CSEN 102", name: "Introduction to Computer Science" },
  { id: "6701a2b3c4d5e6f7a8b9c002", code: "MATH 103", name: "Maths" },
  { id: "6701a2b3c4d5e6f7a8b9c003", code: "CHEMt 102", name: "Chemistry" },
  { id: "6701a2b3c4d5e6f7a8b9c004", code: "PHYS 101", name: "Physics" },
  { id: "6701a2b3c4d5e6f7a8b9c005", code: "CSEN 202", name: "Introduction to Computer Programming" },
  { id: "6701a2b3c4d5e6f7a8b9c006", code: "ELCT 201", name: "Digital Logic Design" },
  { id: "6701a2b3c4d5e6f7a8b9c007", code: "MATH 301", name: "Mathematics III" },
  { id: "6701a2b3c4d5e6f7a8b9c008", code: "CSEN 301", name: "Data Structures and Algorithms" },
  { id: "6701a2b3c4d5e6f7a8b9c009", code: "CSEN 401", name: "Computer Programming Lab" },
  { id: "6701a2b3c4d5e6f7a8b9c010", code: "CSIS 402", name: "Computer Organization and System Programming" },
  { id: "6701a2b3c4d5e6f7a8b9c011", code: "CSEN 501", name: "Data Base I" },
  { id: "6701a2b3c4d5e6f7a8b9c012", code: "DMET 501", name: "Introduction to Media Engineering" },
  { id: "6701a2b3c4d5e6f7a8b9c013", code: "DMET 502", name: "Computer Graphics" },
  { id: "6701a2b3c4d5e6f7a8b9c014", code: "CSEN 601", name: "Computer System Architecture" },
  { id: "6701a2b3c4d5e6f7a8b9c015", code: "CSEN 602", name: "Operating Systems" },
  { id: "6701a2b3c4d5e6f7a8b9c016", code: "CSEN 603", name: "Software Engineering" },
  { id: "6701a2b3c4d5e6f7a8b9c0aa", code: "CSEN 701", name: "Embedded System Architecture" },
  { id: "6701a2b3c4d5e6f7a8b9c0ab", code: "CSEN 702", name: "Microprocessors" },
  { id: "6701a2b3c4d5e6f7a8b9c0ac", code: "CSEN 703", name: "Analysis and Design of Algorithms" },
  { id: "6701a2b3c4d5e6f7a8b9c0ad", code: "CSEN 704", name: "Advanced Computer Lab" },
  { id: "6701a2b3c4d5e6f7a8b9c0ae", code: "DMET 702", name: "Visualization and Animation" },
  { id: "6701a2b3c4d5e6f7a8b9c0af", code: "CSEN 901", name: "Artificial Intelligence" },
  { id: "6701a2b3c4d5e6f7a8b9c0b0", code: "HUMA 1001", name: "Project Management" },
];

/**
 * GET /api/courses
 * Fetches course catalogue records from MongoDB, falling back to standard curriculum courses if empty.
 */
export async function GET() {
  try {
    const docs = await courseRepository.findAll();
    if (docs && docs.length > 0) {
      const data = docs.map((doc) => ({
        id: String(doc._id),
        code: doc.code,
        name: doc.title,
        creditHours: doc.creditHours,
        courseType: doc.courseType,
      }));
      return NextResponse.json(
        { success: true, data },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { success: true, data: FALLBACK_CURRICULUM_COURSES },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("Error fetching catalogue courses:", err);
    // Graceful fallback to curriculum list if DB is temporarily unreachable
    return NextResponse.json(
      { success: true, data: FALLBACK_CURRICULUM_COURSES },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
