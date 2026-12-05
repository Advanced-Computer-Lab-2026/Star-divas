import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { AdvisingChatError, type AdvisingChatService } from "@/services/advisingChat.service";
import type { ChatActor } from "@/types/advisingChat.types";
import { chatQuerySchema, chatSendSchema, chatStudentIdSchema } from "@/validators/advisingChat.validator";

type Context = { params: Promise<{ studentId: string }> };
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const failure = (error: string, status: number, extra?: object) => NextResponse.json({ error, ...extra }, { headers, status });

function respondError(error: unknown) {
  if (error instanceof z.ZodError) return failure("Invalid chat request.", 400, { details: z.flattenError(error) });
  if (error instanceof SyntaxError) return failure("Invalid message body.", 400);
  if (error instanceof AdvisingChatError) {
    return failure(error.message, { access: 403, notFound: 404, conflict: 409 }[error.kind]);
  }
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
    return failure("Chat is temporarily unavailable. Please try again.", 503);
  }
  // Avoid logging the request or database validation errors that may include private messages.
  console.error("Advising chat request failed:", error instanceof Error ? error.name : "UnknownError");
  return failure("Chat could not be loaded or updated.", 500);
}

export function createAdvisingChatHandlers(
  getActor: (request: Request) => Promise<ChatActor | null>, service: AdvisingChatService,
) {
  return {
    async GET(request: Request, context: Context) {
      try {
        const actor = await getActor(request);
        if (!actor) return failure("Sign in to view the conversation.", 401);
        const studentId = chatStudentIdSchema.parse((await context.params).studentId);
        const params = new URL(request.url).searchParams;
        if (new Set(params.keys()).size !== params.size) return failure("Duplicate chat query parameter.", 400);
        const input = chatQuerySchema.parse(Object.fromEntries(params));
        return NextResponse.json({ success: true, data: await service.read(actor, studentId, input) }, { headers });
      } catch (error) {
        return respondError(error);
      }
    },
    async POST(request: Request, context: Context) {
      try {
        const actor = await getActor(request);
        if (!actor) return failure("Sign in to send a message.", 401);
        if (!isSameOriginMutation(request)) return failure("Cross-site requests are not allowed.", 403);
        const studentId = chatStudentIdSchema.parse((await context.params).studentId);
        const input = chatSendSchema.parse(await request.json());
        return NextResponse.json({ success: true, data: await service.send(actor, studentId, input) }, { headers, status: 201 });
      } catch (error) {
        return respondError(error);
      }
    },
  };
}
