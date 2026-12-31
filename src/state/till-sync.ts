// Till sync engine — the offline-first bridge between the local POS store and
// the backend sync contract.
//
// Rules implemented here (see NtangoPOS next-steps guide, "Offline data"):
//   * Refresh: GET /api/sales/sync/pull with the saved cursor on open, when
//     the internet returns, every 60 minutes and when the screen becomes
//     visible again after being stale.
//   * Sell: the sale is already saved on the device by the store. This engine
//     sends it to POST /api/sales/sync/outbox and only marks it synced after
//     the server confirms its device UUID. The backend dedupes replays by that
//     UUID; the in-flight guard here stops a double trigger from sending the
//     same sale twice at once.
//   * Failure: a failed pull never replaces the saved working set and never
//     advances the cursor / "updated at" timestamp.
//
// The engine is deliberately framework-free: React wiring lives in
// src/components/till/till-sync-runtime.tsx, and tests drive this factory with
// injected request functions, storage and clock.

import { toApiError } from "@/api/errors";
import {
  extractUuid,
  pullToCollections,
  saleToUploadBody,
} from "@/api/mappers";
import type {
  BranchDto,
  ConfirmIntentBody,
  CreateIntentBody,
  OutboxResponse,
  PullResponse,
  UploadSaleBody,
} from "@/api/schemas";
import { HOUR_MS } from "@/lib/time";
import type { PosStore } from "./pos-store";

export const SYNC_META_KEY = "ntangopos.sync.v1";
/** Pull / freshness window from the guide: refresh data older than an hour. */
export const PULL_STALE_MS = HOUR_MS;
/** The guide's background refresh cadence: every 60 minutes. */
export const PULL_INTERVAL_MS = HOUR_MS;

export interface SyncStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TillIdentityInput {
  branchId?: string | null;
  cashierId?: string | null;
  cashierName?: string | null;
  branchName?: string | null;
}

export interface FlushResult {
  /** Unsynced sales found at the start of the flush. */
  attempted: number;
  /** Sales the server confirmed and the store marked synced. */
  confirmed: number;
  /** Sales left queued because a prerequisite (e.g. intent) was missing. */
  skipped: number;
  error?: string;
}

interface BranchSyncMeta {
  cursor: number;
  lastPullAt: string | null;
  /** False until the first full pull has replaced the demo seed. */
  initial: boolean;
}

interface SyncMeta {
  version: 1;
  branches: Record<string, BranchSyncMeta>;
}

export interface TillSyncDeps {
  store: PosStore;
  pull: (branchId: string, cursor: number, signal?: AbortSignal) => Promise<PullResponse>;
  uploadOutbox: (sales: UploadSaleBody[]) => Promise<OutboxResponse>;
  /** USSD prerequisite: create the idempotent payment intent (offline-safe replay). */
  createIntent?: (body: CreateIntentBody) => Promise<unknown>;
  /** USSD prerequisite: human confirmation of the intent (idempotent server-side). */
  confirmIntent?: (intentId: string, body: ConfirmIntentBody) => Promise<unknown>;
  /** Owner/manager fallback to resolve a branch when the session carries none. */
  fetchBranches?: () => Promise<BranchDto[]>;
  /** Cursor + last-pull persistence. Defaults to browser localStorage. */
  storage?: SyncStorage | null;
  /** Clock override (epoch ms) for tests. */
  now?: () => number;
  /** Staleness threshold for visibility refreshes (defaults to 60 minutes). */
  staleAfterMs?: number;
}

export interface TillSyncEngine {
  /** Provide the signed-in branch/cashier identity (called from React). */
  bindIdentity: (input: TillIdentityInput | null | undefined) => void;
  /** Pull deltas now. Failures are captured on the store, never thrown. */
  refresh: () => Promise<PullResponse | null>;
  /** Pull only when the last successful pull is missing or older than the window. */
  maybeRefresh: (maxAgeMs?: number) => Promise<boolean>;
  /** Push every unsynced sale through the outbox, one sale per request. */
  flushOutbox: () => Promise<FlushResult>;
  /** Push pending sales, then pull fresh catalogue/stock. Safe to call often. */
  syncAll: () => Promise<void>;
  /** Persisted cursor/timestamp metadata (test/inspection helper). */
  getMeta: () => SyncMeta;
}

function emptyMeta(): SyncMeta {
  return { version: 1, branches: {} };
}

function normalizeMeta(raw: unknown): SyncMeta {
  if (!raw || typeof raw !== "object") return emptyMeta();
  const candidate = raw as Partial<SyncMeta>;
  if (candidate.version !== 1 || !candidate.branches || typeof candidate.branches !== "object") {
    return emptyMeta();
  }
  const branches: Record<string, BranchSyncMeta> = {};
  for (const [branchId, value] of Object.entries(candidate.branches)) {
    const v = value as Partial<BranchSyncMeta> | null;
    branches[branchId] = {
      cursor: typeof v?.cursor === "number" && Number.isFinite(v.cursor) ? v.cursor : 0,
      lastPullAt: typeof v?.lastPullAt === "string" ? v.lastPullAt : null,
      initial: v?.initial === true,
    };
  }
  return { version: 1, branches };
}

function defaultBrowserStorage(): SyncStorage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // Storage can be blocked (private mode / quota); the engine keeps working in memory.
  }
  return null;
}

function errorMessage(error: unknown): string {
  try {
    return toApiError(error).message;
  } catch {
    return error instanceof Error ? error.message : "Sync failed. Sales stay saved on this device.";
  }
}

export function createTillSyncEngine(deps: TillSyncDeps): TillSyncEngine {
  const now = deps.now ?? (() => Date.now());
  const staleAfterMs = deps.staleAfterMs ?? PULL_STALE_MS;
  const storage: SyncStorage | null =
    deps.storage === undefined ? defaultBrowserStorage() : deps.storage;

  let identity: TillIdentityInput | null = null;
  let metaCache: SyncMeta | null = null;
  let refreshPromise: Promise<PullResponse | null> | null = null;
  let flushPromise: Promise<FlushResult> | null = null;

  function readMeta(): SyncMeta {
    if (metaCache) return metaCache;
    let parsed: unknown = null;
    try {
      const raw = storage?.getItem(SYNC_META_KEY);
      parsed = raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      parsed = null;
    }
    metaCache = normalizeMeta(parsed);
    return metaCache;
  }

  function writeMeta(meta: SyncMeta) {
    metaCache = meta;
    try {
      storage?.setItem(SYNC_META_KEY, JSON.stringify(meta));
    } catch {
      // Persistence unavailable; the in-memory cursor still works this session.
    }
  }

  function bindIdentity(input: TillIdentityInput | null | undefined) {
    identity = input ?? null;
    const branchId = extractUuid(input?.branchId);
    const cashierId = extractUuid(input?.cashierId);
    if (branchId && cashierId) {
      deps.store.bindServerIdentity({
        branchId,
        cashierId,
        cashierName: input?.cashierName ?? null,
        branchName: input?.branchName ?? null,
      });
    }
  }

  /** Resolve a UUID branch + cashier, falling back to the first branch for owners. */
  async function ensureIdentity(): Promise<{ branchId: string; cashierId: string | null } | null> {
    const state = deps.store.getState();
    let branchId = extractUuid(identity?.branchId) ?? extractUuid(state.activeBranchId);
    const cashierId = extractUuid(identity?.cashierId) ?? extractUuid(state.cashierId);

    if (!branchId && deps.fetchBranches) {
      try {
        const branches = await deps.fetchBranches();
        const first = branches.find((branch) => branch.status === "active") ?? branches[0];
        const resolvedBranchId = extractUuid(first?.id);
        if (first && resolvedBranchId) {
          branchId = resolvedBranchId;
          identity = {
            ...(identity ?? {}),
            branchId: resolvedBranchId,
            branchName: first.name,
          };
          if (cashierId) {
            deps.store.bindServerIdentity({
              branchId: resolvedBranchId,
              cashierId,
              branchName: first.name,
            });
          }
        }
      } catch (error) {
        deps.store.setSyncError(errorMessage(error));
      }
    }

    if (!branchId) return null;
    return { branchId, cashierId };
  }

  async function refresh(): Promise<PullResponse | null> {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      const resolved = await ensureIdentity();
      if (!resolved) return null;
      const { branchId, cashierId } = resolved;

      const meta = readMeta();
      const previous = meta.branches[branchId] ?? { cursor: 0, lastPullAt: null, initial: false };

      deps.store.setSyncActivity(true);
      try {
        const pull = await deps.pull(branchId, previous.cursor ?? 0);
        const collections = pullToCollections(pull);
        const at = new Date(now()).toISOString();

        deps.store.applyServerData({
          branchId,
          cashierId,
          at,
          // First successful pull replaces the bundled demo snapshot; later
          // pulls are cursor deltas and upsert.
          mode: previous.initial ? "merge" : "replace",
          ...collections,
        });

        meta.branches[branchId] = {
          cursor: pull.nextCursor,
          lastPullAt: at,
          initial: true,
        };
        writeMeta(meta);
        deps.store.setSyncError(null);
        return pull;
      } catch (error) {
        // Deliberately do NOT touch the store collections, cursor or
        // lastPullAt: a failed refresh keeps the last good working set.
        deps.store.setSyncError(errorMessage(error));
        return null;
      } finally {
        deps.store.setSyncActivity(false);
      }
    })();

    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  async function maybeRefresh(maxAgeMs: number = staleAfterMs): Promise<boolean> {
    const resolved = await ensureIdentity();
    if (!resolved) return false;
    const branchMeta = readMeta().branches[resolved.branchId];
    const last = branchMeta?.lastPullAt ?? null;
    if (last) {
      const age = now() - Date.parse(last);
      if (Number.isFinite(age) && age < maxAgeMs) return false;
    }
    const pull = await refresh();
    return pull !== null;
  }

  async function flushOutbox(): Promise<FlushResult> {
    if (flushPromise) return flushPromise;
    flushPromise = (async (): Promise<FlushResult> => {
      const result: FlushResult = { attempted: 0, confirmed: 0, skipped: 0 };
      const initialState = deps.store.getState();
      // The store's online flag already accounts for the Test-offline toggle
      // and browser events. Offline sales stay queued for the next flush.
      if (!initialState.device.online) return result;

      const pending = initialState.sales.filter((sale) => !sale.synced);
      if (pending.length === 0) return result;
      result.attempted = pending.length;
      deps.store.setSyncActivity(true);

      try {
        for (const pendingSale of pending) {
          const sale = deps.store.getState().sales.find((item) => item.id === pendingSale.id);
          if (!sale || sale.synced) continue;

          const wireId = extractUuid(sale.id);
          if (!wireId) {
            result.skipped += 1;
            deps.store.setSyncError(
              `Receipt ${sale.receiptNo} has no device id and stays on this device.`,
            );
            continue;
          }

          try {
            let paymentIntentId: string | null = null;

            if (sale.payment.method === "ussd") {
              const intent = deps.store
                .getState()
                .intents.find((item) => item.saleId === sale.id);
              const intentUuid = intent ? extractUuid(intent.id) : null;
              const channelUuid = intent
                ? extractUuid(intent.channelId)
                : extractUuid(sale.payment.channelId);

              if (!intentUuid || !channelUuid || !deps.createIntent || !deps.confirmIntent) {
                result.skipped += 1;
                deps.store.setSyncError(
                  `USSD sale ${sale.receiptNo} is waiting for its payment intent and was not sent.`,
                );
                continue;
              }

              // Both calls are idempotent server-side, so an offline retry or
              // a lost response never creates a second intent.
              await deps.createIntent({
                id: intentUuid,
                branchId: sale.branchId,
                ussdChannelId: channelUuid,
                amountRwf: sale.total,
                deviceCreatedAt: sale.createdAt,
              });
              const payerName =
                sale.payment.payerName?.trim() || sale.customerName?.trim() || "Walk-in payer";
              await deps.confirmIntent(intentUuid, {
                payerName: payerName.length >= 2 ? payerName : "Walk-in payer",
              });
              paymentIntentId = intentUuid;
            }

            const body = saleToUploadBody(sale, { paymentIntentId });
            const response = await deps.uploadOutbox([body]);
            const confirmedIds = new Set(response.results.map((row) => row.id));

            // Only the server confirming this exact device UUID removes the
            // sale from the outbox.
            if (!confirmedIds.has(body.id)) {
              throw new Error("The server did not confirm this sale id.");
            }

            deps.store.markSalesSynced([sale.id], new Date(now()).toISOString());
            result.confirmed += 1;
          } catch (error) {
            // Stop at the first failure to preserve order; earlier sales are
            // already confirmed and marked, the rest stay queued for retry.
            result.error = errorMessage(error);
            deps.store.setSyncError(result.error);
            break;
          }
        }
        return result;
      } finally {
        deps.store.setSyncActivity(false);
      }
    })();

    try {
      return await flushPromise;
    } finally {
      flushPromise = null;
    }
  }

  async function syncAll(): Promise<void> {
    // Push first so the pull that follows returns stock including these sales.
    await flushOutbox();
    await refresh();
  }

  return {
    bindIdentity,
    refresh,
    maybeRefresh,
    flushOutbox,
    syncAll,
    getMeta: readMeta,
  };
}
