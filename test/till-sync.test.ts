// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { pullResponseSchema, type UploadSaleBody } from "@/api/schemas";
import { TillSyncRuntime } from "@/components/till/till-sync-runtime";
import { createSeedState } from "@/data/seed";
import type { SessionClaims } from "@/lib/session-token";
import { tillStockLevels } from "@/lib/stock";
import { createPosStore, PosProvider, type PosStore } from "@/state/pos-store";
import { SessionProvider } from "@/state/session";
import {
  createTillSyncEngine,
  type SyncStorage,
  type TillSyncEngine,
} from "@/state/till-sync";
import { IDS, makePullResponse, SYNC_IDS } from "./fixtures";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const START_MS = Date.parse("2026-12-31T10:00:00.000Z");

function memoryStorage(): SyncStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

interface Harness {
  store: PosStore;
  engine: TillSyncEngine;
  pull: ReturnType<typeof vi.fn>;
  uploadOutbox: ReturnType<typeof vi.fn>;
  createIntent: ReturnType<typeof vi.fn>;
  confirmIntent: ReturnType<typeof vi.fn>;
  storage: SyncStorage;
  advance: (ms: number) => void;
}

function harness(): Harness {
  const store = createPosStore(createSeedState(), {
    persist: false,
    simulateNetwork: false,
    remoteSync: true,
  });
  let nowMs = START_MS;
  const pull = vi.fn(async () => makePullResponse());
  const uploadOutbox = vi.fn(async (sales: UploadSaleBody[]) => ({
    processed: sales.length,
    results: sales.map((sale) => ({
      id: sale.id,
      status: "synced",
      deduplicated: false,
    })),
  }));
  const createIntent = vi.fn(async () => ({ intent: { id: "x" } }));
  const confirmIntent = vi.fn(async () => ({ intent: { id: "x" } }));
  const storage = memoryStorage();
  const engine = createTillSyncEngine({
    store,
    pull,
    uploadOutbox,
    createIntent,
    confirmIntent,
    storage,
    now: () => nowMs,
  });
  engine.bindIdentity({
    branchId: SYNC_IDS.branch,
    cashierId: SYNC_IDS.cashier,
    cashierName: "Aline Uwase",
    branchName: "Downtown HQ",
  });
  return {
    store,
    engine,
    pull,
    uploadOutbox,
    createIntent,
    confirmIntent,
    storage,
    advance: (ms: number) => {
      nowMs += ms;
    },
  };
}

/** Put the till offline, ring one soap sale, reconnect; return its local id. */
function ringOfflineCashSale(h: Harness, received = 1000): string {
  h.store.setBrowserOnline(false);
  h.store.addToCart(SYNC_IDS.productPiece, 1000); // 1 bar × 1,000
  const result = h.store.completeCashSale(received);
  if (!result.ok) throw new Error(`cash sale failed: ${result.error}`);
  h.store.setBrowserOnline(true);
  return result.saleId;
}

describe("pull refresh", () => {
  it("validates the shared pull fixture against the wire schema", () => {
    expect(pullResponseSchema.safeParse(makePullResponse()).success).toBe(true);
  });

  it("replaces the demo snapshot on first pull and maps stock to milli-units", async () => {
    const h = harness();
    const pull = await h.engine.refresh();
    expect(pull?.nextCursor).toBe(100);

    const state = h.store.getState();
    expect(h.pull).toHaveBeenCalledWith(SYNC_IDS.branch, 0);
    expect(state.products).toHaveLength(2);
    expect(state.products.some((p) => p.id === SYNC_IDS.productPiece)).toBe(
      true,
    );
    expect(state.branches.map((b) => b.id)).toContain(SYNC_IDS.branch);
    expect(state.activeBranchId).toBe(SYNC_IDS.branch);
    expect(state.cashierId).toBe(SYNC_IDS.cashier);
    expect(state.serverStock?.branchId).toBe(SYNC_IDS.branch);
    expect(state.serverStock?.levels[SYNC_IDS.productPiece]).toBe(20_000); // 20 bars
    expect(state.serverStock?.levels[SYNC_IDS.productWeight]).toBe(12_000); // 12 kg
    expect(state.device.lastPullAt).toBe(new Date(START_MS).toISOString());
    expect(h.engine.getMeta().branches[SYNC_IDS.branch]).toMatchObject({
      cursor: 100,
      initial: true,
    });
  });

  it("upserts deltas on later pulls instead of replacing collections", async () => {
    const h = harness();
    await h.engine.refresh();
    const delta = makePullResponse();
    delta.nextCursor = 105;
    delta.changes.products = [
      {
        ...delta.changes.products[0]!,
        name: "Bar soap (extra fresh)",
      },
    ];
    h.pull.mockResolvedValueOnce(delta);

    const pull = await h.engine.refresh();
    expect(pull?.nextCursor).toBe(105);
    // Cursor advanced, and the unchanged second product survives the merge.
    expect(h.engine.getMeta().branches[SYNC_IDS.branch]?.cursor).toBe(105);
    const products = h.store.getState().products;
    expect(products).toHaveLength(2);
    expect(products.find((p) => p.id === SYNC_IDS.productPiece)?.name).toBe(
      "Bar soap (extra fresh)",
    );
  });

  it("runs a stale refresh again after 60 minutes and keeps old data when it fails", async () => {
    const h = harness();
    await h.engine.refresh();
    const firstPullAt =
      h.engine.getMeta().branches[SYNC_IDS.branch]?.lastPullAt;
    expect(firstPullAt).toBe(new Date(START_MS).toISOString());

    // 30 minutes: still fresh, no new request.
    h.advance(30 * 60_000);
    await expect(h.engine.maybeRefresh()).resolves.toBe(false);
    expect(h.pull).toHaveBeenCalledTimes(1);

    // Past 60 minutes: a refresh is due, but the network call fails.
    h.advance(31 * 60_000);
    h.pull.mockRejectedValueOnce(new Error("network down"));
    await expect(h.engine.maybeRefresh()).resolves.toBe(false);
    expect(h.pull).toHaveBeenCalledTimes(2);
    // The retry carries the saved cursor.
    expect(h.pull.mock.calls[1]?.[1]).toBe(100);

    // Failed refresh must not replace data, stock, cursor or the timestamp.
    const state = h.store.getState();
    expect(state.products).toHaveLength(2);
    expect(state.serverStock?.levels[SYNC_IDS.productPiece]).toBe(20_000);
    expect(h.engine.getMeta().branches[SYNC_IDS.branch]).toMatchObject({
      cursor: 100,
      lastPullAt: firstPullAt,
    });
    expect(state.device.lastSyncError).toBeTruthy();

    // Once the server answers again, the cursor and freshness advance.
    const recovery = makePullResponse();
    recovery.nextCursor = 101;
    h.pull.mockResolvedValueOnce(recovery);
    await expect(h.engine.maybeRefresh()).resolves.toBe(true);
    expect(h.engine.getMeta().branches[SYNC_IDS.branch]?.cursor).toBe(101);
  });

  it("resolves the branch through the branches endpoint for an owner session", async () => {
    const store = createPosStore(createSeedState(), {
      persist: false,
      remoteSync: true,
    });
    const branchDto = makePullResponse().changes.branches[0]!;
    const fetchBranches = vi.fn(async () => [branchDto]);
    const pull = vi.fn(async () => makePullResponse());
    const engine = createTillSyncEngine({
      store,
      pull,
      uploadOutbox: vi.fn(async () => ({ processed: 0, results: [] })),
      fetchBranches,
      storage: memoryStorage(),
      now: () => START_MS,
    });
    // No identity bound: owner token has no fixed branch.
    const result = await engine.refresh();
    expect(fetchBranches).toHaveBeenCalledTimes(1);
    expect(pull).toHaveBeenCalledWith(SYNC_IDS.branch, 0);
    expect(result?.nextCursor).toBe(100);
    expect(store.getState().activeBranchId).toBe(SYNC_IDS.branch);
  });
});

describe("outbox sync", () => {
  it("syncs an offline cash sale once, even when flush is triggered twice", async () => {
    const h = harness();
    await h.engine.refresh();

    const saleId = ringOfflineCashSale(h);
    expect(h.store.getState().sales.find((s) => s.id === saleId)?.synced).toBe(
      false,
    );

    // Offline stock is the last-known figure minus the queued sale.
    const pendingStock = tillStockLevels(h.store.getState(), SYNC_IDS.branch);
    expect(pendingStock[SYNC_IDS.productPiece]).toBe(19_000);

    // Two concurrent flush calls share one in-flight flush.
    const [first, second] = await Promise.all([
      h.engine.flushOutbox(),
      h.engine.flushOutbox(),
    ]);
    expect(first.confirmed).toBe(1);
    expect(second.confirmed).toBe(1);
    expect(h.uploadOutbox).toHaveBeenCalledTimes(1);

    const sale = h.store.getState().sales.find((s) => s.id === saleId);
    expect(sale?.synced).toBe(true);

    // The wire body is a valid idempotent sale for the real branch/cashier.
    const body = h.uploadOutbox.mock.calls[0]?.[0]?.[0] as UploadSaleBody;
    expect(body.id).toMatch(UUID_RE);
    expect(body.branchId).toBe(SYNC_IDS.branch);
    expect(body.cashierId).toBe(SYNC_IDS.cashier);
    expect(body.receiptNumber).toMatch(/^DH-\d{4}$/);
    expect(body.paymentMethod).toBe("cash");
    expect(body.cashReceivedRwf).toBe(1000);
    expect(body.changeGivenRwf).toBe(0);
    expect(body.deviceCreatedAt).toBeTruthy();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      productId: SYNC_IDS.productPiece,
      productName: "Bar soap",
      unitPriceRwf: 1000,
      quantity: 1,
      roundedLineTotalRwf: 1000,
    });

    // A later flush has nothing to send.
    await h.engine.flushOutbox();
    expect(h.uploadOutbox).toHaveBeenCalledTimes(1);

    // After confirmation the stock stays at the decremented level until pull.
    expect(
      tillStockLevels(h.store.getState(), SYNC_IDS.branch)[
        SYNC_IDS.productPiece
      ],
    ).toBe(19_000);
  });

  it("marks a sale synced when the server reports it as a deduplicated replay", async () => {
    const h = harness();
    await h.engine.refresh();
    const saleId = ringOfflineCashSale(h);

    h.uploadOutbox.mockImplementationOnce(async (sales: UploadSaleBody[]) => ({
      processed: 1,
      results: sales.map((sale) => ({
        id: sale.id,
        status: "synced",
        deduplicated: true,
      })),
    }));

    const result = await h.engine.flushOutbox();
    expect(result.confirmed).toBe(1);
    expect(h.store.getState().sales.find((s) => s.id === saleId)?.synced).toBe(
      true,
    );
  });

  it("leaves sales queued and records the error when the outbox request fails", async () => {
    const h = harness();
    await h.engine.refresh();
    const saleId = ringOfflineCashSale(h);

    h.uploadOutbox.mockRejectedValueOnce(new Error("server unavailable"));
    const result = await h.engine.flushOutbox();
    expect(result.confirmed).toBe(0);
    expect(result.error).toBeTruthy();
    expect(h.store.getState().sales.find((s) => s.id === saleId)?.synced).toBe(
      false,
    );
    expect(h.store.getState().device.lastSyncError).toBeTruthy();

    // A subsequent successful flush sends the same stable device UUID.
    await h.engine.flushOutbox();
    expect(h.uploadOutbox).toHaveBeenCalledTimes(2);
    const firstBody = h.uploadOutbox.mock.calls[0]?.[0]?.[0] as UploadSaleBody;
    const secondBody = h.uploadOutbox.mock.calls[1]?.[0]?.[0] as UploadSaleBody;
    expect(secondBody.id).toBe(firstBody.id);
    expect(h.store.getState().sales.find((s) => s.id === saleId)?.synced).toBe(
      true,
    );
  });

  it("creates and confirms the USSD intent before uploading a USSD sale", async () => {
    const h = harness();
    await h.engine.refresh();

    h.store.setBrowserOnline(false);
    h.store.addToCart(SYNC_IDS.productPiece, 1000);
    const intentId = h.store.createIntent(SYNC_IDS.channelMtn);
    expect(intentId).toBeTruthy();
    const confirmed = h.store.confirmIntent(intentId!, "Claudine Mukamana");
    expect(confirmed.ok).toBe(true);
    h.store.setBrowserOnline(true);

    const result = await h.engine.flushOutbox();
    expect(result.confirmed).toBe(1);

    const intentUuid = expect.stringMatching(UUID_RE);
    expect(h.createIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        id: intentUuid,
        branchId: SYNC_IDS.branch,
        ussdChannelId: SYNC_IDS.channelMtn,
        amountRwf: 1000,
      }),
    );
    expect(h.confirmIntent).toHaveBeenCalledWith(
      expect.stringMatching(UUID_RE),
      expect.objectContaining({ payerName: "Claudine Mukamana" }),
    );

    const body = h.uploadOutbox.mock.calls[0]?.[0]?.[0] as UploadSaleBody;
    expect(body.paymentMethod).toBe("ussd");
    expect(body.paymentIntentId).toMatch(UUID_RE);
    expect(body.paymentIntentId).toBe(h.createIntent.mock.calls[0]?.[0]?.id);
  });

  it("does not attempt the network while the device is offline", async () => {
    const h = harness();
    await h.engine.refresh();
    ringOfflineCashSale(h); // ends back online after reconnect
    h.store.setBrowserOnline(false);
    const result = await h.engine.flushOutbox();
    expect(result.attempted).toBe(0);
    expect(h.uploadOutbox).not.toHaveBeenCalled();
  });
});
function encodeBase64Url(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function makeCashierToken(): string {
  const payload: SessionClaims = {
    tenantId: IDS.tenant,
    userId: SYNC_IDS.cashier,
    role: "cashier",
    branchId: SYNC_IDS.branch,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  return `${encodeBase64Url({ alg: "HS256", typ: "JWT" })}.${encodeBase64Url(payload)}.sig`;
}

describe("TillSyncRuntime reconnect trigger", () => {
  it("automatically syncs queued offline sales when internet returns", async () => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    const store = createPosStore(createSeedState(), {
      persist: false,
      simulateNetwork: false,
      remoteSync: true,
    });

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/sales/sync/pull")) {
          return new Response(JSON.stringify(makePullResponse()), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.includes("/api/sales/sync/outbox")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as {
            sales: UploadSaleBody[];
          };
          return new Response(
            JSON.stringify({
              processed: body.sales.length,
              results: body.sales.map((sale) => ({
                id: sale.id,
                status: "synced",
                deduplicated: false,
              })),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("Not Found", { status: 404 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    function TestHarness() {
      return createElement(
        SessionProvider,
        {
          initial: { token: makeCashierToken() },
          storage: null,
        } as React.ComponentProps<typeof SessionProvider>,
        createElement(
          PosProvider,
          { store } as React.ComponentProps<typeof PosProvider>,
          createElement(TillSyncRuntime),
        ),
      );
    }

    try {
      await act(async () => {
        root.render(createElement(TestHarness));
      });

      await vi.waitFor(() => {
        expect(store.getState().activeBranchId).toBe(SYNC_IDS.branch);
      });

      act(() => {
        store.setBrowserOnline(false);
        store.addToCart(SYNC_IDS.productPiece, 1000);
      });

      let saleId = "";
      act(() => {
        const result = store.completeCashSale(1000);
        if (result.ok) saleId = result.saleId;
      });
      expect(saleId).toBeTruthy();
      expect(store.getState().sales.find((s) => s.id === saleId)?.synced).toBe(
        false,
      );

      // Simulate internet returning -> TillSyncRuntime must auto-flush outbox
      act(() => {
        store.setBrowserOnline(true);
      });

      await vi.waitFor(() => {
        expect(
          store.getState().sales.find((s) => s.id === saleId)?.synced,
        ).toBe(true);
      });
    } finally {
      act(() => root.unmount());
      container.remove();
      vi.unstubAllGlobals();
    }
  });
});
