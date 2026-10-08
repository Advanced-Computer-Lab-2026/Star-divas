// src/app/api/schedule-templates/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  createScheduleTemplateSchema,
  getScheduleTemplatesQuerySchema,
} from "@/validators/scheduleTemplate.validator";
import {
  scheduleTemplateService,
  ScheduleTemplateAuthenticationError,
  ScheduleTemplateAuthorizationError,
  ScheduleTemplateConflictError,
  ScheduleTemplateNotFoundError,
  ScheduleTemplateValidationError,
} from "@/services/scheduleTemplate.service";

export const runtime = "nodejs";

function scheduleTemplateErrorResponse(error: unknown): NextResponse {
  if (error instanceof ScheduleTemplateAuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ScheduleTemplateAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof ScheduleTemplateConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof ScheduleTemplateValidationError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }
  if (error instanceof ScheduleTemplateNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }

  console.error("Schedule template API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * POST /api/schedule-templates
 * Requirement 28: Coordinator creates a standard schedule template for normal students
 * by major, semester and study group.
 */
export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body" },
        { status: 400 }
      );
    }

    const validationResult = createScheduleTemplateSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const createdTemplate = await scheduleTemplateService.createScheduleTemplate(
      validationResult.data,
      actor
    );

    return NextResponse.json(
      {
        success: true,
        data: createdTemplate,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return scheduleTemplateErrorResponse(error);
  }
}

/**
 * GET /api/schedule-templates?term=<termId>&major=<major>&semester=<semester>
 * List standard schedule templates for a term.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const meta = searchParams.get("meta");

    if (meta === "terms") {
      const actor = await getAuthenticatedActor(request);
      const terms = await scheduleTemplateService.getAvailableTerms(actor);
      return NextResponse.json({ success: true, data: terms }, { status: 200 });
    }

    const rawTerm = searchParams.get("term");
    const term = rawTerm && rawTerm !== "all" && rawTerm !== "" ? rawTerm : undefined;
    const major = searchParams.get("major") ?? undefined;
    const semester = searchParams.get("semester") ?? undefined;
    const studyGroup = searchParams.get("studyGroup") ?? undefined;

    const queryResult = getScheduleTemplatesQuerySchema.safeParse({
      term,
      major,
      semester,
      studyGroup,
    });

    if (!queryResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: queryResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const templates = await scheduleTemplateService.listTemplates(
      queryResult.data.term,
      {
        major: queryResult.data.major,
        semester: queryResult.data.semester,
        studyGroup: queryResult.data.studyGroup,
      },
      actor
    );

    return NextResponse.json(
      {
        success: true,
        count: templates.length,
        data: templates,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return scheduleTemplateErrorResponse(error);
  }
}
