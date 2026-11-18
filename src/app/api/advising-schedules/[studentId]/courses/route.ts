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
import { advisingScheduleBuilderCourseSchema } from "@/validators/advisingScheduleBuilder.validator";

interface RouteContext {
  params: Promise<{ studentId: string }>;
}

function failure(error: unknown) {
  if (error instanceof AdvisingScheduleBuilderAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
  if (error instanceof AdvisingScheduleBuilderAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof AdvisingScheduleBuilderNotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
  if (error instanceof AdvisingScheduleBuilderDeadlineError || error instanceof AdvisingScheduleBuilderConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
  if (error instanceof AdvisingScheduleBuilderDataError) return NextResponse.json({ error: error.message }, { status: 503 });
  console.error("Advising schedule course API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

async function parseInput(request: Request, studentId: string) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { response: NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 }) };
  }
  const parsed = advisingScheduleBuilderCourseSchema.safeParse({ ...body as object, studentId });
  return parsed.success
    ? { data: parsed.data }
    : { response: NextResponse.json({ error: "Invalid schedule request.", details: parsed.error.flatten() }, { status: 400 }) };
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    advisingScheduleBuilderService.authorizeStaff(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const { studentId } = await context.params;
    const parsed = await parseInput(request, studentId);
    if (parsed.response) return parsed.response;
    const data = await advisingScheduleBuilderService.addCourse(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    advisingScheduleBuilderService.authorizeStaff(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const { studentId } = await context.params;
    const parsed = await parseInput(request, studentId);
    if (parsed.response) return parsed.response;
    const data = await advisingScheduleBuilderService.removeCourse(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}
