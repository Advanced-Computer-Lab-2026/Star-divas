import { graduationHandlers } from "@/lib/graduationHandlers";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return graduationHandlers.submitPlan(request, (await context.params).id);
}
