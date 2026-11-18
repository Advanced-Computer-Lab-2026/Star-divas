import { NextResponse } from "next/server";
import {
  ExtraHoursRequestAuthenticationError,
  ExtraHoursRequestAuthorizationError,
  ExtraHoursRequestConflictError,
  ExtraHoursRequestDataError,
  ExtraHoursRequestEligibilityError,
  ExtraHoursRequestNotFoundError,
} from "@/services/extraHoursRequest.service";

export function extraHoursRequestFailure(error: unknown) {
  if (error instanceof ExtraHoursRequestAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
  if (error instanceof ExtraHoursRequestAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof ExtraHoursRequestNotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
  if (error instanceof ExtraHoursRequestConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
  if (error instanceof ExtraHoursRequestEligibilityError) return NextResponse.json({ error: error.message }, { status: 422 });
  if (error instanceof ExtraHoursRequestDataError) return NextResponse.json({ error: error.message }, { status: 503 });
  console.error("Extra-hours request API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
