import { advisorResponse } from "./_http";
import { advisorEmailSchema, advisorMembershipSchema } from "@/validators/advisor.validator";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return advisorResponse(request, async (service, actor) => {
    const email = new URL(request.url).searchParams.get("email");
    return email === null ? service.options(actor) : service.lookup(actor, advisorEmailSchema.parse({ email }).email);
  });
}
export async function PATCH(request: Request) {
  return advisorResponse(request, async (service, actor) => {
    const input = advisorMembershipSchema.parse(await request.json());
    return service.membership(actor, input.email, input.inAdvisingSystem);
  });
}
