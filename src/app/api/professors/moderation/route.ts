import { reviewQuery, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { professorProfileSchema } from "@/validators/professorReview.validator";

export function GET(request: Request) {
  return reviewResponse(request, (actor) =>
    professorReviewService.queue(professorProfileSchema.parse(reviewQuery(request)).page, actor));
}
