import { graduationHandlers } from "@/lib/graduationHandlers";
export const runtime = "nodejs";
export const GET = graduationHandlers.listPlans;
export const POST = graduationHandlers.createPlan;
