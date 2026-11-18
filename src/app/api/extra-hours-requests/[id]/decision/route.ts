import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { extraHoursRequestFailure } from "@/lib/extraHoursRequestHttp";
import { extraHoursRequestService } from "@/services/extraHoursRequest.service";
import { decideExtraHoursRequestSchema, extraHoursRequestIdSchema } from "@/validators/extraHoursRequest.validator";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    extraHoursRequestService.authorizeCoordinator(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const params = extraHoursRequestIdSchema.safeParse(await context.params);
    if (!params.success) {
      return NextResponse.json({ error: "Invalid extra-hours request ID.", details: z.flattenError(params.error) }, { status: 400 });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const parsed = decideExtraHoursRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid decision.", details: z.flattenError(parsed.error) }, { status: 400 });
    }
    const data = await extraHoursRequestService.decide(params.data.id, parsed.data, actor);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return extraHoursRequestFailure(error);
  }
}
