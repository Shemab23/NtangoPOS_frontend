"use client";

import { useEffect, useState } from "react";
import { useTenant } from "@/api/tenant";
import { Icon, type IconName } from "@/components/icons";
import { cx } from "@/components/ui";
import { useOptionalSession } from "@/state/session";
import { BranchesSection } from "./branches-section";
import { CatalogueSection } from "./catalogue-section";
import { ChannelsSection } from "./channels-section";
import { PlanSection } from "./plan-section";
import { ProfileSection } from "./profile-section";
import { ReceiptSection } from "./receipt-section";
import { ReportsSection } from "./reports-section";
import { StaffSection } from "./staff-section";
import { StockSection } from "./stock-section";

const TABS = [
  { id: "profile", label: "Profile", icon: "owner" },
  { id: "branches", label: "Branches", icon: "branch" },
  { id: "staff", label: "Staff & PINs", icon: "user" },
  { id: "catalogue", label: "Catalogue & tax", icon: "tag" },
  { id: "stock", label: "Stock", icon: "box" },
  { id: "channels", label: "USSD channels", icon: "qr" },
  { id: "receipt", label: "Receipt & loyalty", icon: "receipt" },
  { id: "reports", label: "Reports & CSV", icon: "chart" },
  { id: "plan", label: "Plan & change log", icon: "settings" },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: IconName }>;

export type OwnerTab = (typeof TABS)[number]["id"];

export const OWNER_TABS = TABS;

/** Narrow an untrusted ?tab= value to a real panel id; anything else falls back to profile. */
export function resolveOwnerTab(raw: string | null | undefined): OwnerTab {
  return raw && TABS.some((entry) => entry.id === raw) ? (raw as OwnerTab) : "profile";
}

function tabFromLocation(): OwnerTab {
  if (typeof window === "undefined") return "profile";
  return resolveOwnerTab(new URLSearchParams(window.location.search).get("tab"));
}

function initialsFor(name: string): string {
  const words = name
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "N";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

/** Owner desk: compact identity header, one tab rail, one API-backed panel at a time. */
export function OwnerClient({ initialTab = null }: { initialTab?: string | null } = {}) {
  const session = useOptionalSession();
  const tenantQuery = useTenant();
  const tenant = tenantQuery.data ?? null;
  const [tab, setTab] = useState<OwnerTab>(() => resolveOwnerTab(initialTab));

  const shopName = tenant?.name ?? session?.user?.tenantName ?? "Your shop";
  const logoUrl = tenant?.logoUrl ?? session?.user?.tenantLogoUrl ?? null;
  const ownerName = session?.user?.name ?? "Owner";
  const slug = tenant?.slug ?? session?.user?.tenantSlug ?? null;

  // Sidebar links navigate with ?tab=; keep the panel in step with the URL.
  useEffect(() => {
    const onPopState = () => setTab(tabFromLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function selectTab(next: OwnerTab) {
    setTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  return (
    <>
      <main id="main" className="mx-auto max-w-[1480px] px-3 pb-16 pt-3 sm:px-4">
        <header className="rounded-[22px] border border-line bg-enamel-green px-4 py-3.5 text-plaster sm:rounded-[24px] sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 items-center gap-3">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={`${shopName} logo`}
                  className="size-11 shrink-0 rounded-[13px] border border-plaster/20 bg-fresh-coat object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-amber font-display text-base font-extrabold text-ink"
                >
                  {initialsFor(shopName)}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber">
                  Owner · {ownerName}
                </p>
                <h1 className="truncate font-display text-xl font-extrabold leading-tight tracking-[-0.02em] sm:text-2xl">
                  {shopName}
                </h1>
                <p className="truncate text-xs font-semibold text-plaster/70">
                  {slug ? `partners/${slug}` : "Business workspace"} · changes save to your shop database
                </p>
              </div>
            </div>
            <dl className="flex flex-wrap gap-2">
              <div className="rounded-[12px] bg-amber px-3 py-1.5 text-ink">
                <dt className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-ink/65">Plan</dt>
                <dd className="text-sm font-extrabold leading-tight">
                  {tenant ? tenant.planName : tenantQuery.status === "loading" ? "Loading…" : "—"}
                </dd>
              </div>
              <div className="rounded-[12px] border border-plaster/20 bg-plaster/10 px-3 py-1.5">
                <dt className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-plaster/60">Status</dt>
                <dd className="text-sm font-extrabold capitalize leading-tight">
                  {tenant ? tenant.status : tenantQuery.status === "loading" ? "Loading…" : "—"}
                </dd>
              </div>
            </dl>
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
                onClick={() => selectTab(item.id)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                  event.preventDefault();
                  const index = TABS.findIndex((entry) => entry.id === tab);
                  const delta = event.key === "ArrowRight" ? 1 : -1;
                  const next = TABS[(index + delta + TABS.length) % TABS.length];
                  selectTab(next.id);
                  document.getElementById(`owner-tab-${next.id}`)?.focus();
                }}
                className={cx(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-bold transition-colors",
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
          {tab === "profile" ? <ProfileSection /> : null}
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
          NtangoPOS · owner changes are saved to the shop database.
        </p>
      </main>
    </>
  );
}
