import { advisorResponse } from "../_http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return advisorResponse(request, (service, actor) => service.emails(actor));
}
