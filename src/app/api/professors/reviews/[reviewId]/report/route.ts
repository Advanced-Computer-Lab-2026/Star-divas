import { reviewBody, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { reviewIdSchema, reviewReportSchema } from "@/validators/professorReview.validator";

export function POST(request: Request, context: { params: Promise<{ reviewId: string }> }) {
  return reviewResponse(request, async (actor) => professorReviewService.report(
    reviewIdSchema.parse((await context.params).reviewId),
    reviewReportSchema.parse(await reviewBody(request)).reason,
    actor,
  ), 201);
}
