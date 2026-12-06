import { NextResponse } from "next/server";
import {
  AcademicPlannerAuthenticationError, AcademicPlannerAuthorizationError,
  AcademicPlannerConflictError, AcademicPlannerNotFoundError,
} from "@/services/academicPlanner.service";

export function academicPlannerErrorResponse(error: unknown) {
  if (error instanceof AcademicPlannerAuthenticationError) return NextResponse.json({ error: error.message }, { status: 401 });
  if (error instanceof AcademicPlannerAuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof AcademicPlannerNotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
  if (error instanceof AcademicPlannerConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
  console.error("Academic planner request failed", error);
  return NextResponse.json({ error: "Academic planner request failed" }, { status: 500 });
}

