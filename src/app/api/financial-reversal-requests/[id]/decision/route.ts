import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { reversalRequestFailure, reversalResponseHeaders as headers } from "@/lib/financialReversalRequestApi";
import { financialReversalRequestService } from "@/services/financialReversalRequestRuntime.service";
import { decideFinancialReversalSchema, reversalIdSchema } from "@/validators/financialReversalRequest.validator";

export const runtime = "nodejs";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!isSameOriginMutation(request)) return NextResponse.json({ error: "A same-origin request is required." }, { status: 403, headers });
    const id = reversalIdSchema.safeParse((await context.params).id);
    const parsed = decideFinancialReversalSchema.safeParse(await request.json().catch(() => null));
    if (!id.success || !parsed.success) return NextResponse.json({ error: "Provide a valid request, decision and response note of up to 1000 characters." }, { status: 400, headers });
    return NextResponse.json({ success: true, data: await financialReversalRequestService.decide(actor, id.data, parsed.data) }, { headers });
  } catch (error) { return reversalRequestFailure(error); }
}
