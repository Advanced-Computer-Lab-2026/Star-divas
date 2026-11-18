import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { GraduationError, type GraduationService } from "@/services/graduation.service";
import type { GraduationActor } from "@/types/graduation.types";
import { exitExamCandidateQuerySchema, exitExamCreateSchema, exitExamDecisionSchema, exitExamQuerySchema, graduationContextSchema, graduationCreateSchema, graduationDecisionSchema, graduationIdSchema, graduationQuerySchema, graduationUpdateSchema, graduationVersionSchema } from "@/validators/graduation.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
function failure(error: unknown) {
  if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid graduation request.", details: z.flattenError(error) }, { status: 400, headers });
  if (error instanceof GraduationError) return NextResponse.json({ error: error.message, issues: error.issues }, { status: error.status, headers });
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return NextResponse.json({ error: "University records are unavailable. Please try again." }, { status: 503, headers });
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return NextResponse.json({ error: "This request already exists. Reload to see its current status." }, { status: 409, headers });
  console.error("Graduation request failed:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500, headers });
}
export function createGraduationHandlers(getActor: (request: Request) => Promise<GraduationActor | null>, service: GraduationService) {
  const handle = async (request: Request, work: (actor: GraduationActor) => Promise<unknown>, created = false) => {
    try {
      const actor = await getActor(request);
      if (!actor) throw new GraduationError("Sign in to continue.", 401);
      if (request.method !== "GET" && !isSameOriginMutation(request)) throw new GraduationError("Use this site's own form to make changes.", 403);
      return NextResponse.json({ success: true, data: await work(actor) }, { status: created ? 201 : 200, headers });
    } catch (error) { return failure(error); }
  };
  const body = async (request: Request) => {
    try { return await request.json(); } catch { throw new GraduationError("Provide a valid JSON body.", 400); }
  };
  const query = (request: Request) => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].length !== new Set(params.keys()).size) throw new GraduationError("Query parameters must not repeat.", 400);
    return Object.fromEntries(params);
  };
  return {
    exitCandidates: (request: Request) => handle(request, actor => service.exitCandidates(actor, exitExamCandidateQuerySchema.parse(query(request)))),
    listPlans: (request: Request) => handle(request, actor => service.listPlans(actor, graduationQuerySchema.parse(query(request)))),
    context: (request: Request) => handle(request, actor => service.context(actor, graduationContextSchema.parse(query(request)).studentId)),
    getPlan: (request: Request, id: string) => handle(request, actor => service.getPlan(actor, graduationIdSchema.parse(id))),
    createPlan: (request: Request) => handle(request, async actor => service.createPlan(actor, graduationCreateSchema.parse(await body(request))), true),
    updatePlan: (request: Request, id: string) => handle(request, async actor => service.updatePlan(actor, graduationIdSchema.parse(id), graduationUpdateSchema.parse(await body(request)))),
    deletePlan: (request: Request, id: string) => handle(request, async actor => service.deletePlan(actor, graduationIdSchema.parse(id), graduationVersionSchema.parse(await body(request)).version)),
    submitPlan: (request: Request, id: string) => handle(request, async actor => service.submitPlan(actor, graduationIdSchema.parse(id), graduationVersionSchema.parse(await body(request)).version)),
    decidePlan: (request: Request, id: string) => handle(request, async actor => service.decidePlan(actor, graduationIdSchema.parse(id), graduationDecisionSchema.parse(await body(request)))),
    listExits: (request: Request) => handle(request, actor => service.listExits(actor, exitExamQuerySchema.parse(query(request)))),
    createExit: (request: Request) => handle(request, async actor => service.createExit(actor, exitExamCreateSchema.parse(await body(request))), true),
    decideExit: (request: Request, id: string) => handle(request, async actor => service.decideExit(actor, graduationIdSchema.parse(id), exitExamDecisionSchema.parse(await body(request)))),
  };
}
