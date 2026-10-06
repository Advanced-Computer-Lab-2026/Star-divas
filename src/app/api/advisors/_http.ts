import { ZodError } from "zod";
import { AdvisorError } from "@/services/advisor.errors";
import type { AdvisorActor } from "@/types/advisor.types";
import type { AdvisorService } from "@/services/advisor.service";

// Direct-page development workspaces are local-only, not authentication.
// Demo mode uses in-memory fixtures; otherwise it selects an existing database user.
export async function advisorResponse(request: Request, work: (service: AdvisorService, actor: AdvisorActor) => Promise<unknown>) {
  try {
    if (process.env.NODE_ENV !== "development") throw new AdvisorError("Direct advisor workspace access is available only in local development", 403);
    const url = new URL(request.url);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new AdvisorError("Open the workspace through localhost", 403);
    if (request.method !== "GET") {
      if (request.headers.get("origin") !== url.origin) throw new AdvisorError("A same-origin request is required", 403);
    }
    const workspace = request.headers.get("x-advising-workspace") ?? "advisor";
    if (workspace !== "advisor" && workspace !== "coordinator") throw new AdvisorError("Invalid advising workspace", 400);
    const { advisorDemoService, advisorService } = await import("@/services/advisor.service");
    const service = process.env.ADVISOR_DEMO_MODE === "1" ? advisorDemoService : advisorService;
    if (service === advisorService && !process.env.MONGODB_URI) {
      throw new AdvisorError("Configure MONGODB_URI in root .env.local", 503);
    }
    const actor = await service.localWorkspaceActor(workspace);
    return Response.json({ data: await work(service, actor) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AdvisorError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof ZodError) return Response.json({ error: error.issues.map(issue => issue.message).join("; ") }, { status: 400 });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof Error && error.name === "MongooseServerSelectionError") {
      return Response.json({ error: "Database connection unavailable. Check your MongoDB Atlas network access and connection settings." }, { status: 503 });
    }
    console.error("Advisor request failed", error);
    return Response.json({ error: "Unable to complete the advisor request" }, { status: 500 });
  }
}
