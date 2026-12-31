"use client";

// /dashboard — one calm landing page after sign-in, shaped by role:
//   managers: shop-wide or per-branch snapshot, low stock, every shortcut and
//             the "set up cashier sign-in on this till" card;
//   cashiers: their branch's snapshot, that branch's low stock and only the
//             shortcuts they are allowed to open (till, dashboard).
// Every live section has actual + loading + offline variants.

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Notice, cx } from "@/components/ui";
import { useBranches } from "@/api/branches";
import { useDailySummary } from "@/api/reports";
import { useUsers } from "@/api/staff";
import { useStockLevels } from "@/api/stock";
import { useTenant } from "@/api/tenant";
import { ROLE_LABELS } from "@/data/navigation";
import { dashboardContent } from "@/data/dashboard";
import { kigaliToday } from "@/lib/time";
import { useConnection } from "@/state/connection";
import { useSession } from "@/state/session";
import { LowStockCard, LowStockCard_Loading, LowStockCard_Offline } from "./low-stock-card";
import { QuickLinks } from "./quick-links";
import { SummaryCard, SummaryCard_Loading, SummaryCard_Offline } from "./summary-card";
import { TillDeviceCard, TillDeviceCard_Loading, TillDeviceCard_Offline } from "./till-device-card";

const copy = dashboardContent;

export type DeniedReason = "owner" | null;

function kigaliHour(now: Date): number {
  try {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Kigali", hour: "numeric", hour12: false }).format(now),
    );
    return Number.isFinite(hour) ? hour % 24 : now.getHours();
  } catch {
    return now.getHours();
  }
}

function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return copy.greeting.morning;
  if (hour >= 12 && hour < 17) return copy.greeting.afternoon;
  if (hour >= 17 && hour < 21) return copy.greeting.evening;
  return copy.greeting.night;
}

function firstNameOf(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return copy.fallbackName;
  return trimmed.split(/\s+/)[0] ?? copy.fallbackName;
}

export function DashboardClient({ denied = null }: { denied?: DeniedReason }) {
  const session = useSession();
  const connection = useConnection();
  const authenticated = session.status === "authenticated" && session.claims?.mustChangePassword !== true;
  const role = session.role ?? "cashier";
  const isOwner = role === "owner";

  const [today] = useState(() => kigaliToday());
  const [greeting, setGreeting] = useState<string>(copy.greeting.night);
  const [ownerBranchId, setOwnerBranchId] = useState(""); // "" = all branches

  // Greeting depends on the device clock, so set it after mount to avoid hydration drift.
  useEffect(() => {
    // Device clock -> greeting copy; runs once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGreeting(greetingFor(kigaliHour(new Date())));
  }, []);

  const tenant = useTenant(authenticated);
  const branchesQuery = useBranches(authenticated && isOwner);
  const usersQuery = useUsers(authenticated && isOwner);
  const summary = useDailySummary(
    { date: today, branchId: isOwner ? ownerBranchId || undefined : undefined },
    authenticated,
  );

  const branches = branchesQuery.data ?? [];
  const cashierBranchId = session.claims?.branchId ?? null;
  const lowStockBranchId = isOwner ? ownerBranchId || branches[0]?.id || null : cashierBranchId;
  const lowStock = useStockLevels(lowStockBranchId, {
    lowStockOnly: true,
    enabled: authenticated && Boolean(lowStockBranchId),
  });

  const lowStockBranchName = isOwner
    ? branches.find((branch) => branch.id === lowStockBranchId)?.name ?? null
    : session.user?.branchName ?? null;

  const userName = session.user?.name ?? null;
  const shopName = tenant.data?.name ?? session.user?.tenantName ?? null;
  const connectionOffline = connection.phase === "offline";
  const anyOffline =
    connectionOffline ||
    summary.status === "offline" ||
    tenant.status === "offline" ||
    branchesQuery.status === "offline" ||
    usersQuery.status === "offline";

  // ---- Today at a glance
  let summaryNode: React.ReactNode;
  if (summary.status === "loading") {
    summaryNode = <SummaryCard_Loading />;
  } else if (summary.status === "offline") {
    summaryNode = summary.data ? <SummaryCard summary={summary.data} stale /> : <SummaryCard_Offline />;
  } else if (summary.status === "error") {
    summaryNode =
      summary.error?.status === 403 ? (
        <SummaryCard_Offline />
      ) : (
        <SummaryCard_Offline />
      );
  } else {
    summaryNode = <SummaryCard summary={summary.data ?? null} />;
  }

  // ---- Low stock
  let lowStockNode: React.ReactNode;
  if (!lowStockBranchId) {
    lowStockNode = <LowStockCard_Offline levels={null} canManage={isOwner} />;
  } else if (lowStock.status === "loading") {
    lowStockNode = <LowStockCard_Loading />;
  } else if (lowStock.status === "offline") {
    lowStockNode = (
      <LowStockCard_Offline levels={lowStock.data ?? null} branchName={lowStockBranchName} canManage={isOwner} />
    );
  } else if (lowStock.status === "error") {
    lowStockNode = (
      <LowStockCard_Offline levels={null} branchName={lowStockBranchName} canManage={isOwner} />
    );
  } else {
    lowStockNode = (
      <LowStockCard
        levels={lowStock.data ?? []}
        branchName={lowStockBranchName}
        canManage={isOwner}
        stale={anyOffline && lowStock.source === "cache"}
      />
    );
  }

  // ---- Till device card (managers only)
  let deviceNode: React.ReactNode = null;
  if (isOwner) {
    const deviceReady = tenant.data && branchesQuery.status === "success" && usersQuery.status === "success";
    if (tenant.status === "loading" || branchesQuery.status === "loading" || usersQuery.status === "loading") {
      deviceNode = <TillDeviceCard_Loading />;
    } else if (!deviceReady) {
      deviceNode = <TillDeviceCard_Offline />;
    } else {
      deviceNode = (
        <TillDeviceCard
          tenantSlug={tenant.data?.slug ?? null}
          branches={branches}
          users={usersQuery.data ?? []}
          current={session.tillDevice}
          onSave={(device) => session.saveTillDevice(device)}
          onClear={() => session.saveTillDevice(null)}
        />
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-5 sm:px-6 sm:pb-16 sm:pt-7">
      {/* Greeting header */}
      <header className="relative overflow-hidden rounded-[24px] bg-enamel-900 px-5 py-6 text-plaster sm:px-7 sm:py-8">
        <div aria-hidden="true" className="absolute -right-16 -top-20 size-64 rounded-full bg-enamel-700/45 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-24 left-1/3 size-56 rounded-full bg-amber-700/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">
              {copy.eyebrow}
              <span className="rounded-full border border-plaster/20 bg-plaster/10 px-2.5 py-1 text-[10px] tracking-[0.1em] text-plaster/85">
                {ROLE_LABELS[role]}
              </span>
              {shopName ? <span className="font-bold normal-case tracking-normal text-plaster/70">· {shopName}</span> : null}
            </p>
            <h1 className="mt-3 font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[42px]">
              {greeting}, {firstNameOf(userName)}.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-plaster/75 sm:text-base">
              {isOwner ? copy.managerHint : copy.cashierHint}
            </p>
          </div>

          {/* Branch picker for managers (drives the snapshot + low stock) */}
          {isOwner ? (
            <div className="shrink-0">
              <label htmlFor="dashboard-branch" className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-plaster/60">
                Branch
              </label>
              <select
                id="dashboard-branch"
                value={ownerBranchId}
                onChange={(event) => setOwnerBranchId(event.target.value)}
                disabled={branches.length === 0}
                className="mt-1.5 h-11 w-full min-w-[13rem] rounded-full border border-plaster/25 bg-plaster/10 px-4 text-sm font-bold text-plaster focus:border-amber focus:outline-none focus-visible:outline-3 focus-visible:outline-amber disabled:opacity-60"
              >
                <option value="" className="text-ink">
                  All branches
                </option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id} className="text-ink">
                    {branch.name}
                    {branch.status !== "active" ? " (closed)" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-plaster/20 bg-plaster/10 px-3.5 py-2 text-sm font-bold text-plaster/90">
              <Icon name="branch" className="size-4" />
              {session.user?.branchName ?? "Your branch"}
            </p>
          )}
        </div>
      </header>

      {denied === "owner" ? (
        <Notice tone="amber" className="mt-4">
          <span className="inline-flex items-start gap-2">
            <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
            {copy.deniedNotice.owner}
          </span>
        </Notice>
      ) : null}

      {anyOffline ? (
        <div className={cx("mt-4 flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-snug text-amber-800")} role="status">
          <Icon name="wifi-off" className="mt-0.5 size-4 shrink-0" />
          <span>
            {copy.sections.offline}
            {connection.phase === "reconnecting" ? ` ${connection.label}` : ""}
          </span>
        </div>
      ) : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {summaryNode}
        {lowStockNode}
      </div>

      <div className="mt-8">
        <QuickLinks role={role} />
      </div>

      {deviceNode ? <div className="mt-8">{deviceNode}</div> : null}
    </div>
  );
}
