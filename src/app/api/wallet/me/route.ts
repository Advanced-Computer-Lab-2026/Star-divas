import { getAuthenticatedActor } from "@/lib/auth";
import { createWalletHandler } from "@/lib/walletApi";
import { walletService } from "@/services/walletRuntime.service";

export const GET = createWalletHandler(async (request) => {
  const actor = await getAuthenticatedActor(request, { allowDemo: false });
  return actor ? { userId: String(actor._id), role: actor.role, accountStatus: actor.accountStatus } : null;
}, walletService);
