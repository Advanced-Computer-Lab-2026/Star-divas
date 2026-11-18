import { graduationHandlers } from "@/lib/graduationHandlers";
export const runtime = "nodejs";
export const GET = graduationHandlers.listExits;
export const POST = graduationHandlers.createExit;
