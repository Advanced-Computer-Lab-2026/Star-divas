import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import { AdvisingChatRepository } from "@/repositories/advisingChat.repository";
import { AdvisingChatService } from "@/services/advisingChat.service";
import type { ChatActor } from "@/types/advisingChat.types";
import type { IUserDocument } from "@/models/User";

export function toChatActor(actor: IUserDocument): ChatActor {
  return { id: String(actor._id), role: actor.role, accountStatus: actor.accountStatus, studentId: actor.studentId };
}

export async function resolveChatActor(request: Request) {
  const actor = await getAuthenticatedActor(request);
  return actor ? toChatActor(actor) : null;
}

export const advisingChatService = new AdvisingChatService(new AdvisingChatRepository());
