import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { extraHoursRequestFailure } from "@/lib/extraHoursRequestHttp";
import { extraHoursRequestService } from "@/services/extraHoursRequest.service";
import { createExtraHoursRequestSchema, extraHoursRequestQuerySchema } from "@/validators/extraHoursRequest.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    const params = new URL(request.url).searchParams;
    const keys = [...params.keys()];
    if (new Set(keys).size !== keys.length) {
      return NextResponse.json({ error: "Query parameters must not be repeated." }, { status: 400, headers });
    }
    const parsed = extraHoursRequestQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid extra-hours request query.", details: z.flattenError(parsed.error) }, { status: 400, headers });
    }
    const data = await extraHoursRequestService.list(actor, parsed.data);
    return NextResponse.json({ success: true, data }, { headers });
  } catch (error) {
    return extraHoursRequestFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    extraHoursRequestService.authorizeAdvisor(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const parsed = createExtraHoursRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid extra-hours request.", details: z.flattenError(parsed.error) }, { status: 400 });
    }
    const data = await extraHoursRequestService.create(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201, headers });
  } catch (error) {
    return extraHoursRequestFailure(error);
  }
}
