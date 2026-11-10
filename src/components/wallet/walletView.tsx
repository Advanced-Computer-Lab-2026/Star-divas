"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SectionHeading from "@/components/shared/sectionHeading";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { LOGIN_PATH } from "@/constants";
import type { WalletPage } from "@/types/wallet.types";
import WalletHistory from "./walletHistory";
import WalletSummary from "./walletSummary";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; key: string; wallet: WalletPage }
  | { status: "error"; key: string; message: string; access: "signedOut" | "forbidden" | "retry" };

export default function WalletView() {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const params = new URLSearchParams({ limit: "20" });
  const cursor = cursors.at(-1);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  const key = query + ":" + revision;
  const current = state.status !== "loading" && state.key === key ? state : null;
  const wallet = current?.status === "ready" ? current.wallet : null;
  const history = wallet?.history;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/wallet/me?" + query, {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
        });
        const result = await response.json() as { data?: WalletPage; error?: string };
        if (controller.signal.aborted) return;
        if (response.ok && result.data) setState({ status: "ready", key, wallet: result.data });
        else setState({
          status: "error", key,
          access: response.status === 401 ? "signedOut" : response.status === 403 ? "forbidden" : "retry",
          message: result.error ?? "Unable to load your wallet. Please try again.",
        });
      } catch {
        if (!controller.signal.aborted) setState({
          status: "error", key, access: "retry",
          message: "Unable to load your wallet. Check your connection and try again.",
        });
      }
    }
    void load();
    return () => controller.abort();
  }, [query, key]);

  function refresh() {
    setCursors([null]);
    setRevision(value => value + 1);
  }

  return <PageShell>
    <PageHeader kicker="My account" title="My wallet"
      description="Your balance, refunds and wallet payments."
      actions={<>
        <Link href="/student/payments" className={secondaryButtonClasses({ size: "sm" })}>Payment history</Link>
        <Link href="/profile" className={secondaryButtonClasses({ size: "sm" })}>My profile</Link>
        <SecondaryButton size="sm" disabled={!current} onClick={refresh}>Refresh</SecondaryButton>
      </>} />
    <div aria-busy={!current} className="py-section">
      {!current && <Alert>Loading your wallet…</Alert>}
      {current?.status === "error" && <div className="space-y-4">
        <Alert tone="error">{current.message}</Alert>
        {current.access === "signedOut"
          ? <Link href={LOGIN_PATH} className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>
          : current.access === "forbidden"
            ? <Link href="/" className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link>
            : <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}
      </div>}
      {wallet && history && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <WalletSummary balance={wallet.balance} />
        <section aria-labelledby="wallet-history-heading" className="min-w-0 space-y-4">
          <SectionHeading id="wallet-history-heading" title="Transaction history" />
          {history.state === "unavailable" ? <Alert tone="info">
            Your student ID is missing or incomplete, so we cannot show your transaction history.
            Contact university administration to update your account.
          </Alert> : <>
            {history.items.some(item => item.resultingBalance === null) && <Alert tone="info">
              Some transactions have no recorded balance. Contact university administration if you need those details.
            </Alert>}
            {history.items.length > 0
              ? <WalletHistory items={history.items} />
              : <EmptyState title={cursors.length === 1 ? "No wallet transactions yet" : "No more transactions"}>
                {cursors.length === 1
                  ? "Refunds credited to your wallet and payments made from it will appear here."
                  : "Go back to the previous page or refresh to see your latest transactions."}
              </EmptyState>}
            {(cursors.length > 1 || history.nextCursor) && <nav aria-label="Wallet transaction pages"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
              <SecondaryButton size="sm" disabled={cursors.length === 1}
                onClick={() => setCursors(value => value.slice(0, -1))}>Previous</SecondaryButton>
              <span className="text-sm text-muted">Page {cursors.length}</span>
              <SecondaryButton size="sm" disabled={!history.nextCursor}
                onClick={() => setCursors(value => [...value, history.nextCursor])}>Next</SecondaryButton>
            </nav>}
          </>}
        </section>
      </div>}
    </div>
  </PageShell>;
}
