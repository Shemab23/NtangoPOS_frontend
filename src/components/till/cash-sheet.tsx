"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Field, Notice, Sheet, cx, inputClass } from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { usePos } from "@/state/pos-store";

/** Cash payment: amount received, change due, then complete the sale. */
export function CashSheet({
  total,
  itemCount,
  customerName,
  loyaltyLabel,
  branchName,
  onClose,
  onDone,
}: {
  total: number;
  itemCount: number;
  customerName: string | null;
  loyaltyLabel: string | null;
  branchName: string;
  onClose: () => void;
  onDone: (saleId: string) => void;
}) {
  const { state, store } = usePos();
  const [receivedText, setReceivedText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const received = receivedText === "" ? 0 : Number(receivedText);
  const change = received - total;
  const step = Math.ceil(total / 5000) * 5000;
  const chips = Array.from(new Set([total, step, step + 5000, step + 10000])).slice(0, 4);

  function complete() {
    const result = store.completeCashSale(received);
    if (result.ok) onDone(result.saleId);
    else setError(result.error);
  }

  return (
    <Sheet open onClose={onClose} title="Cash payment" subtitle={`${branchName} · ${itemCount} ${itemCount === 1 ? "line" : "lines"}`}>
      <div className="flex items-end justify-between gap-3 rounded-[18px] bg-ink px-4 py-3.5 text-plaster">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/65">Total to pay</p>
          <p className="tnum mt-1 font-display text-4xl font-extrabold leading-none tracking-[-0.02em]">
            {formatRwf(total)} <span className="text-lg font-bold text-plaster/65">RWF</span>
          </p>
        </div>
        {loyaltyLabel ? (
          <span className="mb-1 rounded-full bg-amber px-2.5 py-1 text-xs font-extrabold text-ink">{loyaltyLabel}</span>
        ) : null}
      </div>

      <div className="mt-4">
        <Field label="Cash received (RWF)" htmlFor="cash-received">
          <input
            id="cash-received"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            value={receivedText}
            onChange={(event) => {
              setReceivedText(event.target.value.replace(/\D/g, "").slice(0, 9));
              setError(null);
            }}
            placeholder="0"
            className={cx(inputClass, "tnum h-14 font-display text-2xl font-extrabold")}
          />
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => {
              setReceivedText(String(amount));
              setError(null);
            }}
            className={cx(
              "tnum h-10 rounded-full border px-3.5 text-sm font-bold transition-colors",
              received === amount
                ? "border-ink bg-ink text-plaster"
                : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
            )}
          >
            {amount === total ? `Exact · ${formatRwf(amount)}` : formatRwf(amount)}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {received <= 0 ? (
          <p className="rounded-[14px] border border-dashed border-line-strong px-4 py-3 text-sm text-muted">
            Enter cash received or tap an amount above to see the change.
          </p>
        ) : change < 0 ? (
          <Notice tone="brick">Short by {formatRwf(-change)} RWF. Collect the full total before completing.</Notice>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-[18px] border border-amber/50 bg-amber-wash px-4 py-3.5">
            <span className="text-sm font-bold text-amber-ink">Change due</span>
            <span className="tnum font-display text-3xl font-extrabold leading-none text-ink">
              {formatRwf(change)} <span className="text-sm font-bold text-muted">RWF</span>
            </span>
          </div>
        )}
      </div>

      <p className="mt-3 flex items-start gap-2 text-xs leading-snug text-muted">
        <Icon name="user" className="mt-0.5 size-4 shrink-0" />
        {customerName ? (
          <span>
            <span className="font-bold text-ink">{customerName}</span> is attached to this sale and earns{" "}
            <span className="font-bold text-ink">+1 loyalty mark</span> on the receipt.
          </span>
        ) : (
          <span>No customer attached. Add one in the cart if they collect loyalty marks.</span>
        )}
      </p>

      {error ? (
        <div className="mt-3">
          <Notice tone="brick">{error}</Notice>
        </div>
      ) : null}

      <Button
        size="lg"
        fullWidth
        className="mt-4"
        disabled={received < total || total <= 0}
        onClick={complete}
        icon={<Icon name="cash" className="size-5" />}
      >
        Complete cash sale
      </Button>
      <p className="mt-2 text-center text-xs text-muted">
        {state.device.online
          ? "Saves on this device first, then syncs."
          : "Offline: the sale is saved here and queued in the outbox."}
      </p>
    </Sheet>
  );
}
