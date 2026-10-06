import { advisorResponse } from "../../_http";
import { advisorObjectIdSchema } from "@/validators/advisor.validator";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return advisorResponse(request, async (service, actor) => ({ status: await service.deliverEmail(actor,
    advisorObjectIdSchema.parse((await context.params).id)) }));
}
