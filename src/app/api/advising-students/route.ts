import { advisorResponse } from "../advisors/_http";
import { advisingStudentQuerySchema } from "@/validators/advisor.validator";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return advisorResponse(request, (service, actor) => service.students(actor,
    advisingStudentQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams))));
}
