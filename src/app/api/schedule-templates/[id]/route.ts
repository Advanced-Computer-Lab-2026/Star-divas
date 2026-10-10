// src/app/api/schedule-templates/[id]/route.ts
import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  templateIdParamSchema,
  updateScheduleTemplateSchema,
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

interface RouteContext {
  params: Promise<{ id: string }>;
}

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

  console.error("Schedule template [id] API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * GET /api/schedule-templates/[id]
 * Retrieve details of a specific standard schedule template.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const resolvedParams = await context.params;
    const paramValidation = templateIdParamSchema.safeParse(resolvedParams);

    if (!paramValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid template ID",
          details: paramValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const template = await scheduleTemplateService.getTemplateDetails(
      paramValidation.data.id,
      actor
    );

    return NextResponse.json(
      {
        success: true,
        data: template,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return scheduleTemplateErrorResponse(error);
  }
}

/**
 * PATCH /api/schedule-templates/[id]
 * Requirement 29: Coordinator updates a standard schedule template for normal students
 * by major, semester and study group.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const resolvedParams = await context.params;
    const paramValidation = templateIdParamSchema.safeParse(resolvedParams);

    if (!paramValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid template ID",
          details: paramValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body" },
        { status: 400 }
      );
    }

    const bodyValidation = updateScheduleTemplateSchema.safeParse(rawBody);
    if (!bodyValidation.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: bodyValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const updated = await scheduleTemplateService.updateScheduleTemplate(
      paramValidation.data.id,
      bodyValidation.data,
      actor
    );

    return NextResponse.json(
      {
        success: true,
        data: updated,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return scheduleTemplateErrorResponse(error);
  }
}

/**
 * DELETE /api/schedule-templates/[id]
 * Coordinator deletes a standard schedule template that no student schedule uses.
 */
export async function DELETE(request: Request, context: RouteContext) {
  try {
    const resolvedParams = await context.params;
    const paramValidation = templateIdParamSchema.safeParse(resolvedParams);

    if (!paramValidation.success) {
      return NextResponse.json(
        {
          error: "Invalid template ID",
          details: paramValidation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const actor = await getAuthenticatedActor(request);
    const deleted = await scheduleTemplateService.deleteScheduleTemplate(
      paramValidation.data.id,
      actor
    );

    return NextResponse.json(
      {
        success: true,
        data: deleted,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return scheduleTemplateErrorResponse(error);
  }
}
