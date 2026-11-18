import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import {
  advisingScheduleBuilderService,
  AdvisingScheduleBuilderAuthenticationError,
  AdvisingScheduleBuilderAuthorizationError,
  AdvisingScheduleBuilderConflictError,
  AdvisingScheduleBuilderDataError,
  AdvisingScheduleBuilderDeadlineError,
  AdvisingScheduleBuilderNotFoundError,
} from "@/services/advisingScheduleBuilder.service";
import { advisingScheduleBuilderQuerySchema } from "@/validators/advisingScheduleBuilder.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

function failure(error: unknown) {
  if (error instanceof AdvisingScheduleBuilderAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
  if (error instanceof AdvisingScheduleBuilderAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof AdvisingScheduleBuilderNotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
  if (error instanceof AdvisingScheduleBuilderDeadlineError) return NextResponse.json({ error: error.message }, { status: 409 });
  if (error instanceof AdvisingScheduleBuilderConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
  if (error instanceof AdvisingScheduleBuilderDataError) return NextResponse.json({ error: error.message }, { status: 503 });
  console.error("Advising schedule builder API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    advisingScheduleBuilderService.authorizeStaff(actor);
    const { studentId } = await context.params;
    const query = advisingScheduleBuilderQuerySchema.safeParse({
      studentId,
      termId: new URL(request.url).searchParams.get("termId"),
    });
    if (!query.success) {
      return NextResponse.json({ error: "Invalid schedule request.", details: query.error.flatten() }, { status: 400 });
    }
    const data = await advisingScheduleBuilderService.getSnapshot(
      query.data,
      actor,
    );
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } },
    );
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    advisingScheduleBuilderService.authorizeStaff(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const { studentId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const query = advisingScheduleBuilderQuerySchema.safeParse({ ...body as object, studentId });
    if (!query.success) {
      return NextResponse.json({ error: "Invalid schedule request.", details: query.error.flatten() }, { status: 400 });
    }
    const data = await advisingScheduleBuilderService.createDraft(query.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    advisingScheduleBuilderService.authorizeStaff(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const { studentId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const query = advisingScheduleBuilderQuerySchema.safeParse({ ...body as object, studentId });
    if (!query.success) {
      return NextResponse.json({ error: "Invalid schedule request.", details: query.error.flatten() }, { status: 400 });
    }
    const data = await advisingScheduleBuilderService.saveDraft(query.data, actor);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}
