import { createAdvisingChatHandlers } from "@/lib/advisingChatApi";
import { advisingChatService, resolveChatActor } from "@/services/advisingChat.runtime";

export const runtime = "nodejs";
export const { GET, POST } = createAdvisingChatHandlers(resolveChatActor, advisingChatService);
