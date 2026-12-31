"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { cx } from "@/components/ui";
import { usePos } from "@/state/pos-store";
import { BranchesSection } from "./branches-section";
import { CatalogueSection } from "./catalogue-section";
import { ChannelsSection } from "./channels-section";
import { PlanSection } from "./plan-section";
import { ReceiptSection } from "./receipt-section";
import { ReportsSection } from "./reports-section";
import { StaffSection } from "./staff-section";
import { StockSection } from "./stock-section";

const TABS = [
  { id: "branches", label: "Branches", icon: "owner" },
  { id: "staff", label: "Staff & PINs", icon: "user" },
  { id: "catalogue", label: "Catalogue & tax", icon: "grid" },
  { id: "stock", label: "Stock", icon: "tray" },
  { id: "channels", label: "USSD channels", icon: "qr" },
  { id: "receipt", label: "Receipt & loyalty", icon: "receipt" },
  { id: "reports", label: "Reports & CSV", icon: "download" },
  { id: "plan", label: "Plan & device", icon: "lock" },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: IconName }>;

type OwnerTab = (typeof TABS)[number]["id"];

/** Narrow an untrusted ?tab= value to a real panel id; anything else falls back to branches. */
export function resolveOwnerTab(raw: string | null | undefined): OwnerTab {
  return raw && TABS.some((entry) => entry.id === raw) ? (raw as OwnerTab) : "branches";
}

/** Owner desk: a quiet carved enamel header, a slim tab rail, one panel at a time. */
export function OwnerClient({ initialTab = null }: { initialTab?: string | null } = {}) {
  const { state } = usePos();
  const [tab, setTab] = useState<OwnerTab>(() => resolveOwnerTab(initialTab));

  return (
    <>
      <main id="main" className="mx-auto max-w-[1480px] px-3 pb-16 pt-3 sm:px-4">
        <header className="relative overflow-hidden rounded-[24px] bg-enamel-green text-plaster sm:rounded-[28px]">
          {/* Carved top-right bite: plaster shows through around the owner seal. */}
          <span aria-hidden="true" className="absolute -right-px -top-px size-[78px] rounded-bl-[26px] bg-plaster" />
          <span
            aria-hidden="true"
            className="absolute right-3.5 top-3.5 grid size-12 place-items-center rounded-full bg-amber text-ink"
          >
            <Icon name="owner" className="size-6" />
          </span>

          <div className="px-5 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
            <Link
              href="/till"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-plaster/10 pl-1.5 pr-3.5 text-sm font-bold text-plaster transition-colors hover:bg-plaster/20"
            >
              <Icon name="chevron-left" className="size-5" />
              Back to till
            </Link>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div className="min-w-0 max-w-2xl pr-10">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-amber">
                  Owner desk · {state.tenant.name}
                </p>
                <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-[46px]">
                  The quiet side of the shop.
                </h1>
                <p className="mt-3 max-w-xl text-sm font-semibold leading-snug text-plaster/75 sm:text-base">
                  Branches, staff, prices, stock and the shop&apos;s memory. Nothing here changes how the till works
                  under a customer&apos;s nose.
                </p>
              </div>
              <dl className="flex flex-wrap gap-2">
                <div className="rounded-[14px] bg-amber px-3.5 py-2 text-ink">
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink/65">Plan</dt>
                  <dd className="text-sm font-extrabold leading-tight">{state.tenant.plan}</dd>
                </div>
                <div className="rounded-[14px] border border-plaster/20 bg-plaster/10 px-3.5 py-2">
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-plaster/60">Status</dt>
                  <dd className="text-sm font-extrabold leading-tight">{state.tenant.status}</dd>
                </div>
              </dl>
            </div>
          </div>
        </header>

        <div
          role="tablist"
          aria-label="Owner sections"
          className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 py-1 lg:flex-wrap lg:overflow-visible"
        >
          {TABS.map((item) => {
            const active = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`owner-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`owner-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                  event.preventDefault();
                  const index = TABS.findIndex((entry) => entry.id === tab);
                  const delta = event.key === "ArrowRight" ? 1 : -1;
                  const next = TABS[(index + delta + TABS.length) % TABS.length];
                  setTab(next.id);
                  document.getElementById(`owner-tab-${next.id}`)?.focus();
                }}
                className={cx(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors",
                  active
                    ? "border-ink bg-ink text-plaster"
                    : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                )}
              >
                <Icon name={item.icon} className="size-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`owner-panel-${tab}`}
          aria-labelledby={`owner-tab-${tab}`}
          className="fade-in mt-4"
        >
          {tab === "branches" ? <BranchesSection /> : null}
          {tab === "staff" ? <StaffSection /> : null}
          {tab === "catalogue" ? <CatalogueSection /> : null}
          {tab === "stock" ? <StockSection /> : null}
          {tab === "channels" ? <ChannelsSection /> : null}
          {tab === "receipt" ? <ReceiptSection /> : null}
          {tab === "reports" ? <ReportsSection /> : null}
          {tab === "plan" ? <PlanSection /> : null}
        </div>

        <p className="mt-8 text-center text-xs leading-relaxed text-muted">
          NtangoPOS pilot · changes are saved on this device first.{" "}
          <Link href="/till" className="font-bold text-ink underline decoration-line-strong underline-offset-2 hover:text-enamel-green">
            Back to the till
          </Link>
        </p>
      </main>
    </>
  );
}
