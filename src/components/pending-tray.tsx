"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./icons";
import { Badge, Button, Sheet, buttonClass } from "./ui";
import { formatRwf } from "@/lib/money";
import { formatTime } from "@/lib/time";
import { usePos } from "@/state/pos-store";

/**
 * Minimised pending USSD-QR tray for the current branch. Several payments can
 * wait here while the cashier serves the next customer. Cancelling from the
 * tray logs the QR as cancelled (never confirmable) and returns its items to
 * the till so the cart can be edited and a new QR generated.
 */
export function PendingTray({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, store } = usePos();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [lastCancelled, setLastCancelled] = useState<string | null>(null);

  const branch = state.branches.find((b) => b.id === state.activeBranchId);
  const pending = state.intents
    .filter((intent) => intent.branchId === state.activeBranchId && intent.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const cancelled = state.intents
    .filter((intent) => intent.branchId === state.activeBranchId && intent.status === "cancelled")
    .sort((a, b) => ((a.cancelledAt ?? "") < (b.cancelledAt ?? "") ? 1 : -1));
  const otherBranchPending = state.intents.filter(
    (intent) => intent.branchId !== state.activeBranchId && intent.status === "pending",
  ).length;

  const close = () => {
    setConfirmId(null);
    setLastCancelled(null);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Pending QR tray"
      subtitle={`${branch?.name ?? "Branch"} · ${pending.length} waiting for a customer`}
    >
      {lastCancelled ? (
        <p className="mb-3 rounded-[12px] border border-line bg-plaster px-3.5 py-2.5 text-sm font-semibold text-ink" role="status">
          QR cancelled and logged — it can never be confirmed. {lastCancelled}
        </p>
      ) : null}

      {pending.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-line-strong bg-plaster/60 px-5 py-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-fresh-coat text-muted">
            <Icon name="tray" className="size-6" />
          </span>
          <p className="mt-3 font-display text-lg font-bold text-ink">No payments waiting</p>
          <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-muted">
            Minimise a USSD-QR payment and serve the next customer. It stays here until you confirm or cancel it.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {pending.map((intent) => {
            const isConfirming = confirmId === intent.id;
            const itemCount = intent.lines.length;
            return (
              <li
                key={intent.id}
                className="rounded-[18px] border border-amber/50 bg-amber-wash/55 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="amber">Pending QR</Badge>
                      <span className="truncate text-sm font-bold text-ink">{intent.channelLabel}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-amber-ink">
                      {itemCount} {itemCount === 1 ? "line" : "lines"} · opened {formatTime(intent.createdAt)} · payer name needed
                    </p>
                  </div>
                  <p className="tnum shrink-0 font-display text-xl font-extrabold text-ink">
                    {formatRwf(intent.amount)} <span className="text-xs font-bold text-muted">RWF</span>
                  </p>
                </div>

                <p className="mt-2 break-all rounded-[10px] bg-fresh-coat/80 px-2.5 py-1.5 font-mono text-[13px] font-semibold text-ink">
                  {intent.ussd}
                </p>

                {isConfirming ? (
                  <div className="mt-3 rounded-[12px] border border-brick/30 bg-brick-wash p-3">
                    <p className="text-sm font-semibold leading-snug text-brick">
                      Cancel this QR? It is logged, can never be confirmed, and its items go back to the till.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          store.cancelIntent(intent.id, { restore: true });
                          setLastCancelled(
                            `${intent.channelLabel} · ${formatRwf(intent.amount)} RWF — items returned to the cart.`,
                          );
                          setConfirmId(null);
                        }}
                      >
                        Cancel QR
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmId(null)}>
                        Keep it pending
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Link
                      href={`/pay/${intent.id}`}
                      onClick={close}
                      className={buttonClass("primary", "md")}
                    >
                      <Icon name="qr" className="size-4" />
                      Open QR
                    </Link>
                    <Button variant="secondary" onClick={() => setConfirmId(intent.id)}>
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {otherBranchPending > 0 ? (
        <p className="mt-4 text-xs leading-snug text-muted">
          {otherBranchPending} more pending QR {otherBranchPending === 1 ? "is" : "are"} held at another branch. Switch branch to see{" "}
          {otherBranchPending === 1 ? "it" : "them"}.
        </p>
      ) : null}

      {cancelled.length > 0 ? (
        <details className="group mt-5 rounded-[14px] border border-line bg-plaster/50 px-3.5 py-3">
          <summary className="cursor-pointer list-none text-sm font-bold text-ink">
            <span className="inline-flex items-center gap-2">
              <Icon name="clock" className="size-4 text-muted" />
              Cancelled QR log ({cancelled.length})
              <span className="text-xs font-semibold text-muted group-open:hidden">show</span>
            </span>
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {cancelled.map((intent) => (
              <li
                key={intent.id}
                className="flex items-start justify-between gap-3 border-t border-line pt-2 text-xs text-muted first:border-t-0 first:pt-0"
              >
                <span className="min-w-0">
                  <span className="block font-bold text-ink">{intent.channelLabel}</span>
                  <span className="block break-all font-mono">{intent.ussd}</span>
                  <span className="block">Cancelled {intent.cancelledAt ? formatTime(intent.cancelledAt) : "—"} · never confirmable</span>
                </span>
                <span className="tnum shrink-0 font-bold text-ink">{formatRwf(intent.amount)} RWF</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Sheet>
  );
}
