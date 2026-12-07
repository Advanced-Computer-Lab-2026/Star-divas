import { reviewQuery, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { professorIdSchema, professorProfileSchema } from "@/validators/professorReview.validator";

export function GET(request: Request, context: { params: Promise<{ professorId: string }> }) {
  return reviewResponse(request, async (actor) => professorReviewService.profile(
    professorIdSchema.parse((await context.params).professorId),
    professorProfileSchema.parse(reviewQuery(request)),
    actor,
  ));
}
