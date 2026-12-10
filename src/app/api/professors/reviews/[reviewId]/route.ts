import { reviewBody, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { reviewIdSchema, reviewSubmissionSchema } from "@/validators/professorReview.validator";

type Context = { params: Promise<{ reviewId: string }> };

export function PATCH(request: Request, context: Context) {
  return reviewResponse(request, async (actor) => professorReviewService.submit(
    reviewSubmissionSchema.parse(await reviewBody(request)),
    actor,
    reviewIdSchema.parse((await context.params).reviewId),
  ));
}

export function DELETE(request: Request, context: Context) {
  return reviewResponse(request, async (actor) =>
    professorReviewService.remove(reviewIdSchema.parse((await context.params).reviewId), actor));
}
