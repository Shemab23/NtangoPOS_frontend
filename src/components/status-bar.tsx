"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { PendingTray } from "./pending-tray";
import { Button, Toggle, buttonClass, cx } from "./ui";
import { buildUnsyncedBackup } from "@/lib/csv";
import { downloadTextFile } from "@/lib/download";
import {
  formatDateTime,
  formatRelativeAge,
  HOUR_MS,
  isOlderThan,
} from "@/lib/time";
import { usePos } from "@/state/pos-store";
import { useOptionalSession } from "@/state/session";

/** "Updated 12 minutes ago" line that re-renders each minute while open. */
function FreshnessLine({
  lastPullAt,
  serverMode,
}: {
  lastPullAt: string | null | undefined;
  serverMode?: boolean;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!lastPullAt) {
    return (
      <p className="mt-2 text-xs leading-snug text-muted">
        {serverMode
          ? "Waiting for the first refresh from the server."
          : "No server refresh yet — showing this device's saved sample data."}
      </p>
    );
  }

  const stale = isOlderThan(lastPullAt, HOUR_MS);
  return (
    <div className="mt-2">
      <p className="text-xs font-bold text-ink">
        Data updated {formatRelativeAge(lastPullAt)}
        <span className="ml-1 font-semibold text-muted">
          ({formatDateTime(lastPullAt)})
        </span>
      </p>
      {stale ? (
        <p
          className="mt-1 rounded-[10px] border border-amber/50 bg-amber-wash px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-amber-ink"
          role="status"
        >
          This data is over an hour old. Stock shown is the last known figure —
          refresh when the connection is back.
        </p>
      ) : null}
    </div>
  );
}

function usePopover<T extends HTMLElement>() {
  const [open, setOpen] = useState(false);
  const ref = useRef<T>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node))
        setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return { open, setOpen, anchor: ref };
}

/**
 * Persistent top status bar: branch, online/offline state + unsynced outbox
 * count, minimised QR tray and the door to the owner area.
 */
export function StatusBar() {
  const { state, store } = usePos();
  // Role-aware door: a signed-in session goes back to the dashboard/shell;
  // a bare local-store till (preview, tests) keeps the direct Owner link.
  const session = useOptionalSession();
  const signedIn = session?.status === "authenticated" && session.role !== null;
  const doorHref = signedIn ? "/dashboard" : "/owner";
  const doorLabel = signedIn ? "Dashboard" : "Owner";
  const {
    open: branchOpen,
    setOpen: setBranchOpen,
    anchor: branchAnchor,
  } = usePopover<HTMLDivElement>();
  const {
    open: statusOpen,
    setOpen: setStatusOpen,
    anchor: statusAnchor,
  } = usePopover<HTMLDivElement>();
  const [branchError, setBranchError] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);

  const activeBranch =
    state.branches.find((b) => b.id === state.activeBranchId) ??
    state.branches[0];
  const openBranches = state.branches.filter((b) => b.open);
  const unsynced = state.sales.filter((sale) => !sale.synced).length;
  const pendingCount = state.intents.filter(
    (intent) =>
      intent.branchId === state.activeBranchId && intent.status === "pending",
  ).length;
  const offline = !state.device.online;
  const syncing = state.device.syncing;

  const cashierFor = (branchId: string) =>
    state.staff.find(
      (member) =>
        member.role === "cashier" &&
        member.active &&
        member.branchId === branchId,
    )?.name ?? "No cashier bound";

  const statusLabel = offline ? "Offline" : syncing ? "Syncing…" : "Online";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-plaster">
        <div className="mx-auto flex h-[68px] max-w-[1480px] items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <Link
            href="/till"
            aria-label="NtangoPOS till"
            className="flex h-12 shrink-0 items-center gap-2 rounded-[14px] bg-enamel-green pl-2.5 pr-3 text-plaster transition-colors hover:bg-enamel-deep sm:h-14 sm:pr-4"
          >
            <span
              aria-hidden="true"
              className="grid size-7 place-items-center rounded-[8px] bg-amber font-display text-base font-extrabold leading-none text-ink sm:size-8 sm:text-lg"
            >
              N
            </span>
            <span className="font-display text-lg font-extrabold leading-none tracking-[-0.03em] sm:text-xl">
              <span className="sm:hidden">Ntango</span>
              <span className="hidden sm:inline">NtangoPOS</span>
            </span>
          </Link>

          <div ref={branchAnchor} className="relative hidden sm:block">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={branchOpen}
              onClick={() => {
                if (offline) return;
                setBranchError(null);
                setBranchOpen(!branchOpen);
              }}
              className={cx(
                "inline-flex h-11 max-w-[15rem] items-center gap-2 rounded-full border border-line-strong bg-fresh-coat px-3.5 text-sm font-bold text-ink transition-colors",
                offline ? "cursor-not-allowed opacity-60" : "hover:border-ink",
              )}
            >
              <Icon
                name="owner"
                className="size-4 shrink-0 text-enamel-green"
              />
              <span className="truncate">
                {activeBranch?.name ?? "No branch"}
              </span>
              <Icon
                name="chevron-down"
                className="size-4 shrink-0 text-muted"
              />
            </button>
            {branchOpen ? (
              <div
                role="menu"
                aria-label="Switch branch"
                className="fade-in absolute left-0 top-[calc(100%+8px)] z-50 w-72 rounded-[18px] border border-line bg-fresh-coat p-2 shadow-[0_18px_40px_rgba(20,25,23,0.18)]"
              >
                <p className="px-2 pb-1.5 pt-1 text-xs font-bold uppercase tracking-[0.08em] text-muted">
                  Sell from
                </p>
                {openBranches.map((branch) => {
                  const active = branch.id === state.activeBranchId;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        const result = store.setActiveBranch(branch.id);
                        if (result.ok) {
                          setBranchOpen(false);
                          setBranchError(null);
                        } else {
                          setBranchError(result.error);
                        }
                      }}
                      className={cx(
                        "flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors hover:bg-plaster",
                        active && "bg-enamel-green/10",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-bold text-ink">
                          {branch.name}
                          <span className="font-mono text-[11px] font-semibold text-muted">
                            {branch.code}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {cashierFor(branch.id)}
                        </span>
                      </span>
                      {active ? (
                        <Icon
                          name="check"
                          className="size-4 shrink-0 text-enamel-green"
                        />
                      ) : null}
                    </button>
                  );
                })}
                {branchError ? (
                  <p
                    className="mx-1 mt-2 rounded-[10px] border border-brick/30 bg-brick-wash px-2.5 py-2 text-xs font-semibold text-brick"
                    role="alert"
                  >
                    {branchError}
                  </p>
                ) : null}
                <p className="px-2 pb-1 pt-2 text-xs leading-snug text-muted">
                  Pending QR trays stay with their branch.
                </p>
              </div>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div ref={statusAnchor} className="relative">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={statusOpen}
                aria-label={`Connection: ${statusLabel}${unsynced > 0 ? `, ${unsynced} unsynced` : ""}. Open connection and sync panel.`}
                onClick={() => setStatusOpen(!statusOpen)}
                className={cx(
                  "inline-flex h-11 items-center gap-2 rounded-full border px-3 text-sm font-bold transition-colors",
                  offline
                    ? "border-amber bg-amber text-ink"
                    : unsynced > 0
                      ? "border-amber/60 bg-amber-wash text-amber-ink hover:border-amber"
                      : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                )}
              >
                <Icon
                  name={offline ? "wifi-off" : "wifi"}
                  className="size-4 shrink-0"
                />
                <span>{statusLabel}</span>
                {unsynced > 0 ? (
                  <span
                    className={cx(
                      "tnum inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-extrabold",
                      offline ? "bg-ink text-plaster" : "bg-amber text-ink",
                    )}
                  >
                    {unsynced}
                    <span className="sr-only">
                      {" "}
                      unsynced {unsynced === 1 ? "sale" : "sales"}
                    </span>
                  </span>
                ) : null}
              </button>

              {statusOpen ? (
                <div
                  role="dialog"
                  aria-label="Connection and sync"
                  className="fade-in absolute right-0 top-[calc(100%+8px)] z-50 w-[min(21rem,calc(100vw-1.5rem))] rounded-[18px] border border-line bg-fresh-coat p-4 shadow-[0_18px_40px_rgba(20,25,23,0.18)]"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={cx(
                        "grid size-10 shrink-0 place-items-center rounded-full",
                        offline
                          ? "bg-amber text-ink"
                          : "bg-enamel-green/10 text-enamel-green",
                      )}
                    >
                      <Icon
                        name={offline ? "wifi-off" : "wifi"}
                        className="size-5"
                      />
                    </span>
                    <div>
                      <p className="font-display text-base font-extrabold leading-tight text-ink">
                        {offline ? "Working offline" : "Connected"}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-muted">
                        {offline
                          ? "Keep selling. Sales are saved on this device and wait in the outbox."
                          : "The till still works if the network drops."}
                      </p>
                    </div>
                  </div>

                  <div
                    className={cx(
                      "mt-3 rounded-[12px] border px-3 py-2.5 text-sm font-semibold leading-snug",
                      unsynced > 0
                        ? "border-amber/50 bg-amber-wash text-amber-ink"
                        : "border-enamel-green/25 bg-enamel-green/10 text-enamel-deep",
                    )}
                  >
                    {unsynced > 0
                      ? `${unsynced} ${unsynced === 1 ? "sale is" : "sales are"} saved here, waiting to sync.`
                      : "Nothing waiting. Every sale here is synced."}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Last sync:{" "}
                    {state.device.lastSyncAt
                      ? formatDateTime(state.device.lastSyncAt)
                      : "not yet"}
                  </p>
                  <FreshnessLine
                    lastPullAt={state.device.lastPullAt}
                    serverMode={state.device.serverMode}
                  />
                  {state.device.lastSyncError ? (
                    <p
                      className="mt-2 rounded-[10px] border border-brick/30 bg-brick-wash px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-brick"
                      role="alert"
                    >
                      {state.device.lastSyncError}
                    </p>
                  ) : null}

                  <div className="mt-3 flex items-center justify-between gap-3 rounded-[12px] border border-line bg-plaster/60 px-3 py-2.5">
                    <div>
                      <p
                        id="offline-sim-label"
                        className="text-sm font-bold text-ink"
                      >
                        Test offline mode
                      </p>
                      <p className="text-xs leading-snug text-muted">
                        Pretend the network dropped.
                      </p>
                    </div>
                    <Toggle
                      checked={state.device.offlineSim}
                      onChange={(next) => store.setOfflineSim(next)}
                      label="Test offline mode"
                      describedBy="offline-sim-label"
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={offline || syncing}
                      onClick={() => store.syncNow()}
                      icon={<Icon name="refresh" className="size-4" />}
                    >
                      {syncing ? "Syncing…" : "Sync now"}
                    </Button>
                    <Button
                      size="sm"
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
                      Backup
                    </Button>
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-muted">
                    Syncing only uploads sales. It never confirms a mobile-money
                    payment — a person always does that.
                  </p>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setTrayOpen(true)}
              aria-label={`Pending QR tray, ${pendingCount} waiting`}
              className={cx(
                "inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-bold transition-colors",
                pendingCount > 0
                  ? "border-amber bg-amber text-ink hover:bg-[#cf7d16]"
                  : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
              )}
            >
              <Icon name="tray" className="size-4 shrink-0" />
              <span className="hidden md:inline">Tray</span>
              <span
                className={cx(
                  "tnum inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-extrabold",
                  pendingCount > 0
                    ? "bg-ink text-plaster"
                    : "bg-ink/8 text-muted",
                )}
              >
                {pendingCount}
              </span>
            </button>

            <Link
              href={doorHref}
              aria-label={signedIn ? "Dashboard" : "Owner area"}
              className={buttonClass("ink", "md", "h-11 px-3 sm:px-3.5")}
            >
              <Icon name={signedIn ? "home" : "owner"} className="size-4" />
              <span className="hidden sm:inline">{doorLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      <PendingTray open={trayOpen} onClose={() => setTrayOpen(false)} />
    </>
  );
}
