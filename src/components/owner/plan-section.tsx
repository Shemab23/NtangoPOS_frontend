"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Badge, Button, Notice, Toggle, cx } from "@/components/ui";
import { buildUnsyncedBackup } from "@/lib/csv";
import { downloadTextFile } from "@/lib/download";
import { formatDateTime } from "@/lib/time";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";
import { PartnerListingCard } from "./partner-listing-card";

/** Plan & device: what the pilot plan includes, sync health, backups, audit log. */
export function PlanSection() {
  const { state, store } = usePos();
  const { tenant, device } = state;
  const { flags } = tenant;
  const [saved, setSaved] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const unsynced = state.sales.filter((sale) => !sale.synced).length;
  const offline = !device.online;

  const planRows: Array<{ label: string; detail: string; value: string; on: boolean }> = [
    {
      label: "Branches",
      detail: "Each branch has its own stock, cashier and pending QR tray.",
      value: `${flags.maxBranches} branches`,
      on: true,
    },
    {
      label: "Staff seats",
      detail: "Owner plus cashiers with 4-digit PINs.",
      value: `${flags.maxUsers} seats`,
      on: true,
    },
    {
      label: "Sales history",
      detail: "Days of history kept in the working view.",
      value: `${flags.historyDays} days`,
      on: true,
    },
    {
      label: "Receipt branding",
      detail: "Logo at the top of the thermal receipt.",
      value: flags.receiptBranding ? "Included" : "Not included",
      on: flags.receiptBranding,
    },
    {
      label: "Loyalty discount rule",
      detail: "One optional owner rule on top of score-only marks.",
      value: flags.loyaltyDiscounts ? "Included" : "Not included",
      on: flags.loyaltyDiscounts,
    },
    {
      label: "Advanced CSV filters",
      detail: "Category, customer and receipt-number filters in exports.",
      value: flags.advancedExports ? "Included" : "Not included",
      on: flags.advancedExports,
    },
  ];

  const audit = [...state.auditLog].reverse().slice(0, 12);

  function staffName(id: string) {
    return state.staff.find((member) => member.id === id)?.name ?? "Staff";
  }

  return (
    <div className="flex flex-col gap-4">
      <PartnerListingCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <OwnerCard
          title="Plan & flags"
          description="Pilot tenants are set up and changed by hand. There is no billing screen, upgrade button or monthly prompt — a plan change is a manual database or CLI step by the NtangoPOS team."
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[12px] bg-enamel-green px-3 py-2 font-display text-base font-extrabold leading-none text-plaster">
              {tenant.name}
            </span>
            <Badge tone="amber">{tenant.plan}</Badge>
            <Badge tone="green">{tenant.status}</Badge>
          </div>
          <ul className="mt-3 divide-y divide-line rounded-[18px] border border-line bg-plaster/40 px-3.5">
            {planRows.map((row) => (
              <li key={row.label} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{row.label}</p>
                  <p className="text-xs leading-snug text-muted">{row.detail}</p>
                </div>
                <span
                  className={cx(
                    "shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold leading-none",
                    row.on ? "bg-enamel-green/10 text-enamel-deep" : "bg-ink/5 text-muted line-through",
                  )}
                >
                  {row.value}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-snug text-muted">
            Plan limits never block selling, offline sync or a basic date-range export. They only cap adding branches
            and staff, or hide an add-on.
          </p>
        </OwnerCard>

        <div className="flex flex-col gap-4">
          <OwnerCard
            title="This device & sync"
            description="The till keeps selling when the network drops. Sales made offline wait in the outbox on this device until a connection returns."
          >
            <div
              className={cx(
                "flex items-start gap-3 rounded-[18px] px-4 py-3.5",
                offline ? "bg-amber text-ink" : "bg-enamel-green/10 text-enamel-deep",
              )}
            >
              <span
                className={cx(
                  "grid size-10 shrink-0 place-items-center rounded-full",
                  offline ? "bg-ink text-plaster" : "bg-enamel-green text-plaster",
                )}
              >
                <Icon name={offline ? "wifi-off" : "wifi"} className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-lg font-extrabold leading-tight">
                  {offline ? "Working offline" : "Online"}
                </p>
                <p className="mt-0.5 text-xs font-semibold leading-snug opacity-85">
                  {offline
                    ? "New sales are saved here and marked waiting to sync. Nothing is lost if the browser closes."
                    : `${unsynced} ${unsynced === 1 ? "sale is" : "sales are"} waiting to sync. Last sync: ${
                        device.lastSyncAt ? formatDateTime(device.lastSyncAt) : "not yet"
                      }.`}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/60 px-3.5 py-3">
              <div>
                <p id="owner-offline-label" className="text-sm font-bold text-ink">
                  Test offline mode
                </p>
                <p className="text-xs leading-snug text-muted">
                  Pretend the network dropped on this device. Sales queue in the outbox.
                </p>
              </div>
              <Toggle
                checked={device.offlineSim}
                onChange={(next) => store.setOfflineSim(next)}
                label="Test offline mode"
                describedBy="owner-offline-label"
              />
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button
                onClick={() => {
                  store.syncNow();
                  setSaved(
                    offline
                      ? null
                      : unsynced > 0
                        ? "Sync started — the outbox clears when it finishes."
                        : "Everything is already synced. Last sync time refreshed.",
                  );
                }}
                disabled={offline || device.syncing}
                icon={<Icon name="refresh" className={cx("size-4", device.syncing && "animate-spin")} />}
              >
                {device.syncing ? "Syncing…" : "Sync now"}
              </Button>
              <Button
                variant="secondary"
                disabled={unsynced === 0}
                onClick={() =>
                  downloadTextFile(
                    `ntango-unsynced-${new Date().toISOString().slice(0, 10)}.json`,
                    buildUnsyncedBackup(state.sales),
                    "application/json",
                  )
                }
                icon={<Icon name="download" className="size-4" />}
              >
                Backup unsynced ({unsynced})
              </Button>
            </div>
            <p className="mt-2 text-xs leading-snug text-muted">
              Syncing only uploads queued sales. It never confirms a mobile-money payment — a person does that after
              checking the customer&apos;s phone, then enters the payer&apos;s name.
            </p>
            <SavedNote message={saved} />
          </OwnerCard>

          <OwnerCard
            title="Demo data"
            description="This pilot build runs on a local snapshot in this browser. Reset it to hand the device to a new cashier or start tests fresh."
          >
            {resetOpen ? (
              <div className="rounded-[18px] border border-brick/30 bg-brick-wash p-4">
                <p className="text-sm font-semibold leading-snug text-brick">
                  Reset everything on this device? Every sale, product edit, channel change, customer mark and audit
                  entry saved in this browser is replaced by the sample Ntango Staples shop.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    onClick={() => {
                      store.resetAll();
                      setResetOpen(false);
                      setSaved("Demo data restored — three open branches and the sample catalogue are back.");
                    }}
                  >
                    Yes, reset everything
                  </Button>
                  <Button variant="secondary" onClick={() => setResetOpen(false)}>
                    Keep my data
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setResetOpen(true);
                  setSaved(null);
                }}
                icon={<Icon name="refresh" className="size-4" />}
              >
                Reset demo data…
              </Button>
            )}
            <SavedNote message={saved} />
          </OwnerCard>
        </div>
      </div>

      <OwnerCard
        title="Change log"
        description="A quiet trail of owner actions and payment decisions on this device — newest first. Cancelled QRs are logged here and in the pending tray."
      >
        {audit.length === 0 ? (
          <p className="rounded-[16px] border border-dashed border-line-strong bg-plaster/60 px-4 py-6 text-center text-sm text-muted">
            No changes recorded yet. Selling, confirming a QR, saving a channel or adjusting stock adds a line here.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {audit.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                <span
                  aria-hidden="true"
                  className={cx(
                    "mt-1 grid size-7 shrink-0 place-items-center rounded-full",
                    entry.action.startsWith("payment.cancelled")
                      ? "bg-brick-wash text-brick"
                      : entry.action.startsWith("payment.")
                        ? "bg-amber-wash text-amber-ink"
                        : "bg-enamel-green/10 text-enamel-green",
                  )}
                >
                  <Icon
                    name={
                      (
                        {
                          "payment.intent": "qr",
                          "payment.cancelled": "close",
                          "payment.confirmed": "check",
                          "sale.cash": "cash",
                          "stock.receive": "plus",
                          "stock.adjust": "edit",
                        } as Partial<Record<string, IconName>>
                      )[entry.action] ?? "receipt"
                    }
                    className="size-3.5"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold leading-snug text-ink">{entry.detail}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    <span className="font-mono">{entry.action}</span> · {staffName(entry.byStaffId)} ·{" "}
                    {formatDateTime(entry.at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {state.auditLog.length > audit.length ? (
          <p className="mt-3 text-xs text-muted">
            Showing the latest {audit.length} of {state.auditLog.length} entries.
          </p>
        ) : null}
      </OwnerCard>

      {offline ? (
        <Notice tone="amber">
          You are viewing the owner desk offline. Selling, editing and sync tests still work on this device; anything
          queued waits for the connection to return.
        </Notice>
      ) : null}
    </div>
  );
}
