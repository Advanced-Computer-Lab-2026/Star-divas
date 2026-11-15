import { graduationHandlers } from "@/lib/graduationHandlers";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { return graduationHandlers.getPlan(request, (await context.params).id); }
export async function PATCH(request: Request, context: Context) { return graduationHandlers.updatePlan(request, (await context.params).id); }
export async function DELETE(request: Request, context: Context) { return graduationHandlers.deletePlan(request, (await context.params).id); }
