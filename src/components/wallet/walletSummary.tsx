import React from "react";
import type { WalletPage } from "@/types/wallet.types";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function WalletSummary({ balance }: { balance: WalletPage["balance"] }) {
  return <aside aria-label="Wallet summary" className="grid min-w-0 gap-6 sm:grid-cols-2 lg:order-last lg:grid-cols-1">
    <section aria-labelledby="wallet-balance-heading" className="min-w-0 space-y-4 rounded-md border border-signature-coral bg-signature-coral p-6 text-on-primary">
      <h2 id="wallet-balance-heading" className="text-title-md font-normal">Current balance</h2>
      {balance.state === "available" ? <>
        <p className="break-words text-display-md font-normal">{formatWalletAmount(balance.amount)}</p>
        <p className="text-sm">Your available wallet balance.</p>
      </> : <>
        <p className="text-title-lg font-normal">Not recorded</p>
        <p className="text-sm">Contact university administration to confirm your wallet balance.</p>
      </>}
    </section>
    <section aria-labelledby="wallet-guide-heading" className="space-y-4 rounded-md border border-signature-cream bg-signature-cream p-6 text-ink">
      <h2 id="wallet-guide-heading" className="text-title-md font-normal">Understanding your wallet</h2>
      <p className="text-sm text-body">Credits add money to your wallet. Debits are payments made from it.</p>
      <p className="text-sm text-body">Refunds appear as separate credits, keeping the original payment in your history.</p>
    </section>
  </aside>;
}
