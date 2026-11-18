import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { reversalRequestFailure, reversalResponseHeaders as headers } from "@/lib/financialReversalRequestApi";
import { financialReversalRequestService } from "@/services/financialReversalRequestRuntime.service";
import { financialReversalQuerySchema, submitFinancialReversalSchema } from "@/validators/financialReversalRequest.validator";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].length !== new Set(params.keys()).size) return NextResponse.json({ error: "Query parameters must not repeat." }, { status: 400, headers });
    const parsed = financialReversalQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsed.success) return NextResponse.json({ error: "Invalid reversal-request filters." }, { status: 400, headers });
    return NextResponse.json({ success: true, data: await financialReversalRequestService.workspace(actor, parsed.data) }, { headers });
  } catch (error) { return reversalRequestFailure(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!isSameOriginMutation(request)) return NextResponse.json({ error: "A same-origin request is required." }, { status: 403, headers });
    const parsed = submitFinancialReversalSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Choose a financial record and provide a reason of up to 1000 characters." }, { status: 400, headers });
    return NextResponse.json({ success: true, data: await financialReversalRequestService.submit(actor, parsed.data) }, { status: 201, headers });
  } catch (error) { return reversalRequestFailure(error); }
}
