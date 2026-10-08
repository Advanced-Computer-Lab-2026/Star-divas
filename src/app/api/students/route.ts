import { NextRequest } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { listStudents } from "@/services/student-directory.service";
import { studentDirectoryQuerySchema } from "@/validators/student-directory.validator";

export async function GET(request: NextRequest) {
  const parsed = studentDirectoryQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return Response.json({ error: "Invalid student directory filters", issues: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor) return Response.json({ error: "Authentication required" }, { status: 401 });
    if (actor.role !== "coordinator" && actor.role !== "administrator") {
      return Response.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const students = await listStudents(parsed.data);
    return Response.json(
      {
        students,
        canManageAccounts: actor.role === "administrator",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to load the student directory", error);
    return Response.json({ error: "Unable to load students" }, { status: 503 });
  }
}