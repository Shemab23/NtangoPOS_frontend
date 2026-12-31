"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Notice, Sheet, buttonClass } from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { isValidChannel, renderUssd } from "@/lib/ussd";
import { usePos } from "@/state/pos-store";

/** Step one of a USSD-QR payment: pick one of the tenant's active channels. */
export function ChannelPicker({
  total,
  itemCount,
  onClose,
  onCreated,
}: {
  total: number;
  itemCount: number;
  onClose: () => void;
  onCreated: (intentId: string) => void;
}) {
  const { state, store } = usePos();
  const [error, setError] = useState<string | null>(null);
  const channels = state.channels.filter((channel) => channel.active && isValidChannel(channel));

  function choose(channelId: string) {
    const intentId = store.createIntent(channelId);
    if (intentId) onCreated(intentId);
    else setError("Could not create the QR. Check that the cart and channel template are valid.");
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Take USSD-QR payment"
      subtitle={`${itemCount} ${itemCount === 1 ? "line" : "lines"} · ${formatRwf(total)} RWF · choose the customer's wallet`}
    >
      {channels.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-line-strong bg-plaster/60 px-5 py-7 text-center">
          <p className="font-display text-lg font-bold text-ink">No active USSD channel</p>
          <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-muted">
            Add or activate a channel in the owner area. The cart stays as it is while you do.
          </p>
          <Link href="/owner" className={buttonClass("secondary", "md", "mt-4")}>
            Open owner area
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {channels.map((channel) => {
            const ussd = renderUssd(channel.template, channel, total);
            return (
              <li key={channel.id}>
                <button
                  type="button"
                  onClick={() => choose(channel.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-line bg-fresh-coat p-3.5 text-left transition-colors hover:border-enamel-green hover:bg-enamel-green/5 active:translate-y-px"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-enamel-green/10 text-enamel-green">
                      <Icon name="qr" className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-base font-extrabold leading-tight text-ink">
                        {channel.label}
                      </span>
                      <span className="mt-0.5 block break-all font-mono text-xs font-semibold text-ink">{ussd}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted">
                        Pay to <span className="font-bold text-ink">{channel.accountName}</span>
                      </span>
                    </span>
                  </span>
                  <Icon name="arrow-right" className="size-5 shrink-0 text-enamel-green" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <div className="mt-3">
          <Notice tone="brick">{error}</Notice>
        </div>
      ) : null}

      <p className="mt-4 rounded-[12px] bg-plaster px-3.5 py-3 text-xs leading-snug text-muted">
        Next you will see the QR, the full raw USSD code and the recipient account name. You can minimise it to the tray
        and serve the next customer.
      </p>
    </Sheet>
  );
}
