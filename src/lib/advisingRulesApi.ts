import { NextResponse } from "next/server";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { AdvisingRulesError } from "@/services/advisingRules.errors";

export function advisingRulesErrorResponse(error: unknown): NextResponse {
  if (error instanceof AdvisingRulesError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("Advising rules API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export function assertSameOrigin(request: Request): void {
  if (request.method !== "GET" && !isSameOriginMutation(request)) {
    throw new AdvisingRulesError("Open this page in the app to make changes.", 403);
  }
}
