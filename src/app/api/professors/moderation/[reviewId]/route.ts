import { reviewBody, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { reviewIdSchema, reviewModerationSchema } from "@/validators/professorReview.validator";

export function PATCH(request: Request, context: { params: Promise<{ reviewId: string }> }) {
  return reviewResponse(request, async (actor) => professorReviewService.moderate(
    reviewIdSchema.parse((await context.params).reviewId),
    reviewModerationSchema.parse(await reviewBody(request)),
    actor,
  ));
}
