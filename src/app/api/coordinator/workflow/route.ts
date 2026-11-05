import { getAuthenticatedActor } from "@/lib/auth";
import { getCoordinatorWorkflowDashboard } from "@/services/coordinatorWorkflowDashboard.service";

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor) {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }
    if (actor.role !== "coordinator") {
      return Response.json({ error: "Coordinator access required" }, { status: 403 });
    }

    const dashboard = await getCoordinatorWorkflowDashboard();
    return Response.json(
      { success: true, data: dashboard },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } },
    );
  } catch (error) {
    console.error("Failed to load the Coordinator workflow dashboard", error);
    return Response.json({ error: "Unable to load the workflow dashboard" }, { status: 503 });
  }
}
