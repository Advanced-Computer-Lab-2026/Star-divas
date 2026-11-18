import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { extraHoursRequestFailure } from "@/lib/extraHoursRequestHttp";
import { extraHoursRequestService } from "@/services/extraHoursRequest.service";
import { extraHoursRequestIdSchema } from "@/validators/extraHoursRequest.validator";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await getAuthenticatedActor(request);
    extraHoursRequestService.authorizeAdvisor(actor);
    if (!isSameOriginMutation(request)) {
      return NextResponse.json({ error: "A same-origin request is required." }, { status: 403 });
    }
    const params = extraHoursRequestIdSchema.safeParse(await context.params);
    if (!params.success) {
      return NextResponse.json({ error: "Invalid extra-hours request ID.", details: z.flattenError(params.error) }, { status: 400 });
    }
    const data = await extraHoursRequestService.withdraw(params.data.id, actor);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return extraHoursRequestFailure(error);
  }
}
