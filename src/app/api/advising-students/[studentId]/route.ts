import { advisorResponse } from "../../advisors/_http";
import { advisorAssignmentSchema, advisorObjectIdSchema, advisingStudentIdSchema } from "@/validators/advisor.validator";
export const runtime = "nodejs";
type Context = { params: Promise<{ studentId: string }> };
export async function GET(request: Request, context: Context) {
  return advisorResponse(request, async (service, actor) => service.student(actor,
    advisingStudentIdSchema.parse((await context.params).studentId),
    advisorObjectIdSchema.optional().parse(new URL(request.url).searchParams.get("term") ?? undefined)));
}
export async function PATCH(request: Request, context: Context) {
  return advisorResponse(request, async (service, actor) => {
    const body = await request.json();
    const input = advisorAssignmentSchema.parse({ studentId: (await context.params).studentId, advisorId: body?.advisorId });
    return service.assign(actor, input.studentId, input.advisorId);
  });
}
