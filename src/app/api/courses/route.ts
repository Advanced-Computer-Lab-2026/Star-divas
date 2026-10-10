import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import { courseService } from "@/services/course.service";
import {
  courseErrorResponse,
  parseJsonBody,
} from "@/app/api/courses/_http";
import { courseCatalogueSchema } from "@/validators/course.validator";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    const data = await courseService.listCourses(actor);
    return NextResponse.json(
      { success: true, data, count: data.length },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return courseErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const parsedBody = await parseJsonBody(request);
    if ("response" in parsedBody) return parsedBody.response;
    const parsed = courseCatalogueSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: z.flattenError(parsed.error),
        },
        { status: 400 }
      );
    }

    const data = await courseService.createCourse(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    return courseErrorResponse(error);
  }
}
