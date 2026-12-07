import { reviewQuery, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { professorDirectorySchema } from "@/validators/professorReview.validator";

export function GET(request: Request) {
  return reviewResponse(request, (actor) =>
    professorReviewService.directory(professorDirectorySchema.parse(reviewQuery(request)), actor));
}
