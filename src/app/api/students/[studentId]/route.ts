import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { listStudents } from "@/services/student-directory.service";
import { z } from "zod";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ studentId: string }> };

const studentIdSchema = z.string().trim().min(1).max(100);

export async function GET(request: NextRequest, context: RouteContext) {
  const parsedStudentId = studentIdSchema.safeParse((await context.params).studentId);
  if (!parsedStudentId.success) {
    return NextResponse.json({ error: "Invalid student ID" }, { status: 400 });
  }

  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const students = await listStudents({ search: parsedStudentId.data });
    const student = students.find((entry) => entry.studentId === parsedStudentId.data);
    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    return NextResponse.json({ student });
  } catch (error) {
    console.error("Failed to load student details", error);
    return NextResponse.json({ error: "Unable to load student details" }, { status: 503 });
  }
}