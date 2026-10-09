import "server-only";
import { walletRepository } from "@/repositories/wallet.repository";
import { WalletService } from "@/services/wallet.service";

export const walletService = new WalletService(walletRepository);
