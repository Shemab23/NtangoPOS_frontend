import { describe, expect, it } from "vitest";
import { extractUuid, mergeById, pullToCollections, saleToUploadBody } from "@/api/mappers";
import { createSeedState } from "@/data/seed";
import { tillStockLevels } from "@/lib/stock";
import { formatRelativeAge, HOUR_MS, isOlderThan } from "@/lib/time";
import type { Sale } from "@/lib/types";
import { createPosStore } from "@/state/pos-store";
import { makePullResponse, SYNC_IDS } from "./fixtures";

describe("extractUuid", () => {
  it("returns bare UUIDs and recovers the suffix from prefixed local ids", () => {
    const uuid = "11111111-1111-4111-8111-111111111111";
    expect(extractUuid(uuid)).toBe(uuid);
    expect(extractUuid(`sale-${uuid}`)).toBe(uuid);
    expect(extractUuid(`pay-${uuid}`)).toBe(uuid);
    expect(extractUuid(`SALE-${uuid.toUpperCase()}`)).toBe(uuid);
  });

  it("returns null for missing or non-UUID ids", () => {
    expect(extractUuid(null)).toBeNull();
    expect(extractUuid(undefined)).toBeNull();
    expect(extractUuid("sale-seed-0001")).toBeNull();
    expect(extractUuid("not-an-id")).toBeNull();
  });
});

describe("pullToCollections", () => {
  it("maps every pull collection and converts stock to milli-units", () => {
    const collections = pullToCollections(makePullResponse());
    expect(collections.branches[0]).toMatchObject({ id: SYNC_IDS.branch, name: "Downtown HQ", open: true });
    expect(collections.staff[0]).toMatchObject({ id: SYNC_IDS.cashier, role: "cashier", branchId: SYNC_IDS.branch });
    expect(collections.taxGroups.map((t) => t.name)).toEqual(["Exempt", "VAT 18%"]);
    expect(collections.categories[0]?.name).toBe("Household");
    expect(collections.products).toHaveLength(2);
    expect(collections.channels[0]).toMatchObject({ id: SYNC_IDS.channelMtn, recipient: "123456" });
    expect(collections.customers[0]).toMatchObject({ id: SYNC_IDS.customer, marks: 8 });
    expect(collections.stockMilli[SYNC_IDS.productPiece]).toBe(20_000);
    expect(collections.stockMilli[SYNC_IDS.productWeight]).toBe(12_000);
  });
});

describe("mergeById", () => {
  it("replaces matching rows in place and appends new ones", () => {
    const current = [
      { id: "a", v: 1 },
      { id: "b", v: 2 },
    ];
    const merged = mergeById(current, [
      { id: "b", v: 20 },
      { id: "c", v: 3 },
    ]);
    expect(merged).toEqual([
      { id: "a", v: 1 },
      { id: "b", v: 20 },
      { id: "c", v: 3 },
    ]);
    expect(mergeById(current, [])).toBe(current);
  });
});

describe("saleToUploadBody", () => {
  function remoteCashSale(qtyMilli = 1500, received = 2000): Sale {
    const store = createPosStore(createSeedState(), { persist: false, simulateNetwork: false });
    const collections = pullToCollections(makePullResponse());
    store.applyServerData({
      branchId: SYNC_IDS.branch,
      cashierId: SYNC_IDS.cashier,
      at: "2026-12-31T10:00:00.000Z",
      mode: "replace",
      ...collections,
    });
    store.addToCart(SYNC_IDS.productPiece, qtyMilli);
    const result = store.completeCashSale(received);
    if (!result.ok) throw new Error(result.error);
    const sale = store.getState().sales.find((item) => item.id === result.saleId);
    if (!sale) throw new Error("sale missing");
    return sale;
  }

  it("maps a cash sale to a valid outbox body with decimal quantity and integer money", () => {
    const sale = remoteCashSale();
    const body = saleToUploadBody(sale);
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(body.branchId).toBe(SYNC_IDS.branch);
    expect(body.cashierId).toBe(SYNC_IDS.cashier);
    expect(body.paymentMethod).toBe("cash");
    expect(body.cashReceivedRwf).toBe(2000);
    expect(body.changeGivenRwf).toBe(500);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      productId: SYNC_IDS.productPiece,
      quantity: 1.5,
      unitPriceRwf: 1000,
      roundedLineTotalRwf: 1500,
      taxName: "Exempt",
      taxRatePercent: 0,
    });
    expect(body.items[0]?.taxAmountRwf).toBe(0);
    expect(body.deviceCreatedAt).toBe(sale.createdAt);
  });

  it("omits a one-character payer name that the backend would reject", () => {
    const sale = remoteCashSale();
    const withShortName: Sale = { ...sale, customerName: "A" };
    const body = saleToUploadBody(withShortName);
    expect(body.payerName).toBeUndefined();
  });

  it("refuses to map a demo seed sale whose ids are not UUIDs", () => {
    const seedStore = createPosStore(createSeedState(), { persist: false });
    const seedSale = seedStore.getState().sales[0]!;
    expect(() => saleToUploadBody(seedSale)).toThrow(/UUID/);
  });
});

describe("tillStockLevels", () => {
  it("falls back to the movement ledger before any server pull", () => {
    const store = createPosStore(createSeedState(), { persist: false });
    const state = store.getState();
    const levels = tillStockLevels(state, "br-kim");
    // Seed opening stock for potatoes in Kimironko is 22 kg.
    expect(levels["p-potato"]).toBe(22_000);
  });

  it("uses the server snapshot and subtracts only unsynced sales", () => {
    const levels = tillStockLevels(
      {
        stockMovements: [],
        sales: [
          { id: "1", branchId: "b1", synced: false, lines: [{ productId: "p1", qtyMilli: 250 }] },
          { id: "2", branchId: "b1", synced: true, lines: [{ productId: "p1", qtyMilli: 999 }] },
        ] as unknown as Sale[],
        serverStock: { branchId: "b1", levels: { p1: 5000 } },
      },
      "b1",
    );
    expect(levels.p1).toBe(4750); // 5000 − 250 pending; the synced sale is already in 5000
  });
});

describe("relative freshness", () => {
  const now = Date.parse("2026-12-31T12:00:00.000Z");
  it("formats minutes and hours", () => {
    expect(formatRelativeAge(new Date(now - 12 * 60_000).toISOString(), now)).toBe("12 minutes ago");
    expect(formatRelativeAge(new Date(now - 90 * 60_000).toISOString(), now)).toBe("1 hour ago");
    expect(formatRelativeAge(new Date(now - 30_000).toISOString(), now)).toBe("just now");
    expect(formatRelativeAge(null, now)).toBe("not yet updated");
  });

  it("flags timestamps older than one hour", () => {
    expect(isOlderThan(new Date(now - 61 * 60_000).toISOString(), HOUR_MS, now)).toBe(true);
    expect(isOlderThan(new Date(now - 30 * 60_000).toISOString(), HOUR_MS, now)).toBe(false);
    expect(isOlderThan(null, HOUR_MS, now)).toBe(true);
  });
});
