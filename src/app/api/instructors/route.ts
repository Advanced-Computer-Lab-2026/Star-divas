import { NextResponse } from "next/server";
import { courseOfferingRepository } from "@/repositories/courseOffering.repository";

export const runtime = "nodejs";

const DEFAULT_INSTRUCTORS = [
  "Dr. Slim Abdennadher",
  "Dr. Haythem Ismail",
  "Dr. Milad Ghantous",
  "Dr. Amr El-Mougy",
  "Dr. Mervat Abu-Elkheir",
  "Dr. Hoda Hosny",
  "Dr. Wassim Alexan",
  "Eng. Nouran Hassan",
  "Eng. Karim Soliman",
  "Eng. Youssef Nabil",
];

/**
 * GET /api/instructors
 * Returns distinct instructor names aggregated from course offerings,
 * supplemented with standard academic staff names.
 */
export async function GET() {
  try {
    const dbInstructors = await courseOfferingRepository.getDistinctInstructors();
    const set = new Set<string>([...dbInstructors, ...DEFAULT_INSTRUCTORS]);
    const sorted = Array.from(set).sort((a, b) => a.localeCompare(b));

    return NextResponse.json(
      { success: true, data: sorted },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("Error fetching aggregated instructors:", err);
    return NextResponse.json(
      { success: true, data: DEFAULT_INSTRUCTORS.sort() },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
