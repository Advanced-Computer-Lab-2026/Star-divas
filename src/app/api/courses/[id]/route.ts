import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import {
  courseErrorResponse,
  parseJsonBody,
} from "@/app/api/courses/_http";
import { courseService } from "@/services/course.service";
import {
  courseCatalogueSchema,
  courseIdParamSchema,
} from "@/validators/course.validator";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function parseId(context: RouteContext) {
  const parsed = courseIdParamSchema.safeParse(await context.params);
  if (!parsed.success) {
    return {
      response: NextResponse.json(
        {
          error: "Validation failed",
          details: z.flattenError(parsed.error),
        },
        { status: 400 }
      ),
    };
  }
  return { id: parsed.data.id };
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const parsed = await parseId(context);
    if ("response" in parsed) return parsed.response;
    const data = await courseService.getCourse(parsed.id, actor);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return courseErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const parsed = await parseId(context);
    if ("response" in parsed) return parsed.response;
    const parsedBody = await parseJsonBody(request);
    if ("response" in parsedBody) return parsedBody.response;
    const input = courseCatalogueSchema.safeParse(parsedBody.body);
    if (!input.success) {
      return NextResponse.json(
        { error: "Validation failed", details: z.flattenError(input.error) },
        { status: 400 }
      );
    }

    const data = await courseService.updateCourse(
      parsed.id,
      input.data,
      actor
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return courseErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const parsed = await parseId(context);
    if ("response" in parsed) return parsed.response;
    await courseService.deleteCourse(parsed.id, actor);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return courseErrorResponse(error);
  }
}
