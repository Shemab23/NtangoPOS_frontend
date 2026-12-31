"use client";

import { useEffect, useState } from "react";
import { fetchBranches } from "@/api/branches";
import {
  confirmPaymentIntentRequest,
  createPaymentIntentRequest,
} from "@/api/payments";
import { pullDeltasRequest, uploadOutboxRequest } from "@/api/sales";
import {
  createTillSyncEngine,
  PULL_INTERVAL_MS,
  type TillSyncEngine,
} from "@/state/till-sync";
import { usePosStore } from "@/state/pos-store";
import { useOptionalSession } from "@/state/session";
import {
  fingerprintWorkbookState,
  loadDirectoryHandle,
  syncWorkbookToFolder,
} from "@/lib/offline-workbook";

const FLUSH_DEBOUNCE_MS = 500;

export function TillSyncRuntime() {
  const store = usePosStore();
  const session = useOptionalSession();

  // One engine per mounted cashier route, created once. The factory only
  // touches storage through a guarded accessor, so this is safe during render
  // and SSR (where storage resolves to null).
  const [engine] = useState<TillSyncEngine>(() =>
    createTillSyncEngine({
      store,
      pull: pullDeltasRequest,
      uploadOutbox: uploadOutboxRequest,
      createIntent: createPaymentIntentRequest,
      confirmIntent: confirmPaymentIntentRequest,
      fetchBranches,
    }),
  );

  const status = session?.status ?? "anonymous";
  const authenticated = status === "authenticated";
  const grace = session?.offlineTillSession ?? null;
  const graceActive = grace !== null;
  const branchId =
    session?.claims?.branchId ??
    session?.user?.branchId ??
    grace?.claims.branchId ??
    grace?.user?.branchId ??
    session?.tillDevice?.branchId ??
    null;
  const cashierId =
    session?.claims?.userId ??
    session?.user?.id ??
    grace?.claims.userId ??
    grace?.user?.id ??
    session?.tillDevice?.userId ??
    null;
  const branchName =
    session?.user?.branchName ??
    grace?.user?.branchName ??
    session?.tillDevice?.branchName ??
    null;
  const cashierName =
    session?.user?.name ??
    grace?.user?.name ??
    session?.tillDevice?.userName ??
    null;

  const workbookFingerprint = fingerprintWorkbookState(store.getState());
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const dir = await loadDirectoryHandle();
      if (!dir || cancelled) return;
      const outcome = await syncWorkbookToFolder(dir, store.getState(), {
        requestPermission: false,
      });
      if (!cancelled && outcome.status === "locked_or_denied") {
        store.setSyncError(outcome.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [store, workbookFingerprint]);

  useEffect(() => {
    engine.bindIdentity({ branchId, cashierId, branchName, cashierName });

    if (!authenticated) {
      store.registerSyncHandler(null);
      if (graceActive) {
        store.setSyncError(
          "Session expired — sign in again to sync queued sales.",
        );
      }
      return;
    }

    store.registerSyncHandler(() => {
      void engine.syncAll();
    });

    // Open: push any queued sales, then pull the working set.
    void engine.syncAll();

    // Background cadence (the guide's 60-minute refresh). The effect re-runs
    // (and this timer is recreated) whenever the signed-in state changes.
    const intervalId = window.setInterval(() => {
      void engine.refresh();
    }, PULL_INTERVAL_MS);

    // Browsers can pause timers while the tab is hidden: re-check on return.
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void engine.maybeRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Promptly flush sales created while the till is open, and run syncAll()
    // whenever connectivity returns (offline -> online).
    let wasOnline = store.getState().device.online;
    const knownPending = new Set(
      store
        .getState()
        .sales.filter((sale) => !sale.synced)
        .map((sale) => sale.id),
    );
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = store.subscribe(() => {
      const current = store.getState();
      const isOnline = current.device.online;
      const reconnected = !wasOnline && isOnline;
      wasOnline = isOnline;

      if (!isOnline) return;

      const pending = current.sales.filter((sale) => !sale.synced);
      const fresh = pending.filter((sale) => !knownPending.has(sale.id));
      knownPending.clear();
      for (const sale of pending) knownPending.add(sale.id);

      if (reconnected) {
        if (debounce) clearTimeout(debounce);
        void engine.syncAll();
        return;
      }

      if (fresh.length === 0) return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        void engine.flushOutbox().then(() => engine.refresh());
      }, FLUSH_DEBOUNCE_MS);
    });

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
      if (debounce) clearTimeout(debounce);
      store.registerSyncHandler(null);
    };
    // Primitive deps only: re-run when the signed-in identity actually changes.
  }, [
    engine,
    store,
    authenticated,
    graceActive,
    branchId,
    cashierId,
    branchName,
    cashierName,
  ]);

  return null;
}
