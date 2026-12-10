import { reviewBody, reviewResponse } from "@/lib/professorReviewApi";
import { professorReviewService } from "@/services/professorReview.service";
import { reviewSubmissionSchema } from "@/validators/professorReview.validator";

export function GET(request: Request) {
  return reviewResponse(request, (actor) => professorReviewService.workspace(actor));
}

export function POST(request: Request) {
  return reviewResponse(request, async (actor) =>
    professorReviewService.submit(reviewSubmissionSchema.parse(await reviewBody(request)), actor), 201);
}
