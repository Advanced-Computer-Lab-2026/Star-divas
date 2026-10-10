import { ZodError } from "zod";
import { AdvisorError } from "@/services/advisor.errors";
import type { AdvisorActor } from "@/types/advisor.types";
import type { AdvisorService } from "@/services/advisor.service";
import { getAuthenticatedActor } from "@/lib/auth";
import { DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";

// Every advising action uses the signed-in account, never a client workspace header.
export async function advisorResponse(request: Request, work: (service: AdvisorService, actor: AdvisorActor) => Promise<unknown>) {
  try {
    if (request.method !== "GET") {
      if (!isSameOriginMutation(request)) throw new AdvisorError("A same-origin request is required", 403);
    }
    const user = await getAuthenticatedActor(request);
    if (!user) throw new AdvisorError("Sign in to access the advising workspace", 401);
    const readsAsAdministrator = user.role === "administrator" && request.method === "GET";
    if (user.role !== "advisor" && user.role !== "coordinator" && !readsAsAdministrator) throw new AdvisorError("You do not have access to the advising workspace", 403);
    const { advisorService } = await import("@/services/advisor.service");
    const actor: AdvisorActor = {
      _id: String(user._id), fullName: user.fullName, email: user.email,
      role: user.role as AdvisorActor["role"], inAdvisingSystem: user.inAdvisingSystem === true,
    };
    return Response.json({ data: await work(advisorService, actor) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AdvisorError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof ZodError) return Response.json({ error: error.issues.map(issue => issue.message).join("; ") }, { status: 400 });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof DatabaseConnectionError || (error instanceof Error && error.name === "MongooseServerSelectionError")) {
      return Response.json({ error: "Database connection unavailable. Check your MongoDB Atlas network access and connection settings." }, { status: 503 });
    }
    console.error("Advisor request failed", error);
    return Response.json({ error: "Unable to complete the advisor request" }, { status: 500 });
  }
}
