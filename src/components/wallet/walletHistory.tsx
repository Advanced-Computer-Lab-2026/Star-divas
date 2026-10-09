import React from "react";
import StatusBadge from "@/components/ui/statusBadge";
import { WALLET_MOVEMENT_LABELS } from "@/constants/wallet";
import type { WalletMovement } from "@/types/wallet.types";
import { formatWalletAmount } from "@/utils/wallet.utils";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo",
});

export default function WalletHistory({ items }: { items: WalletMovement[] }) {
  return <ul className="divide-y divide-hairline rounded-md border border-hairline bg-canvas">
    {items.map(item => <li key={item.id} className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h3 className="text-title-md font-normal text-ink">{WALLET_MOVEMENT_LABELS[item.type]}</h3>
          <time dateTime={item.createdAt} className="block text-sm text-muted">
            {dateFormat.format(new Date(item.createdAt))} · Cairo
          </time>
        </div>
        <div className="space-y-2">
          <p className="break-words text-title-md font-normal text-ink">
            <span className="sr-only">{item.direction === "credit" ? "Credit: " : "Debit: "}</span>
            {item.direction === "credit" ? "+" : "−"}{formatWalletAmount(item.amount)}
          </p>
          <StatusBadge tone={item.direction === "credit" ? "success" : "neutral"}>
            {item.direction === "credit" ? "Money in" : "Money out"}
          </StatusBadge>
        </div>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-caption text-muted">Transaction reference</dt>
          <dd className="mt-1 break-words text-sm font-medium text-ink">{item.referenceNumber}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-caption text-muted">Balance after transaction</dt>
          <dd className="mt-1 break-words text-sm font-medium text-ink">
            {item.resultingBalance === null ? "Not recorded" : formatWalletAmount(item.resultingBalance)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-caption text-muted">Related extra-hours request</dt>
          <dd className="mt-1 break-words text-sm font-medium text-ink">{item.relatedRequestId ?? "Not recorded"}</dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Transaction status</dt>
          <dd className="mt-1 text-sm font-medium text-ink">{item.status === "refunded" ? "Refunded" : "Completed"}</dd>
        </div>
      </dl>
    </li>)}
  </ul>;
}
