import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import {
  WalletAccessError, WalletAuthenticationError, WalletCursorError, WalletDataError, type WalletService,
} from "@/services/wallet.service";
import type { WalletActor } from "@/types/wallet.types";
import { walletQuerySchema } from "@/validators/wallet.validator";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export function createWalletHandler(
  getActor: (request: Request) => Promise<WalletActor | null>,
  service: WalletService,
) {
  return async function GET(request: Request) {
    try {
      const actor = await getActor(request);
      if (!actor) throw new WalletAuthenticationError("Sign in to view your wallet.");
      const params = new URL(request.url).searchParams;
      if (new Set(params.keys()).size !== [...params.keys()].length) {
        throw new WalletCursorError("Query parameters must not be repeated.");
      }
      const query = walletQuerySchema.parse(Object.fromEntries(params));
      return NextResponse.json({ success: true, data: await service.getOwnWallet(actor, query) }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: "Invalid wallet request.", details: z.flattenError(error) }, { status: 400, headers });
      }
      if (error instanceof WalletAuthenticationError) return failure(error.message, 401);
      if (error instanceof WalletAccessError) return failure(error.message, 403);
      if (error instanceof WalletCursorError) return failure(error.message, 400);
      if (error instanceof WalletDataError) return failure(error.message, 503);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
        return failure("We can't reach your wallet right now. Please try again.", 503);
      }
      console.error("Unable to load wallet:", error);
      return failure("Internal server error", 500);
    }
  };
}
