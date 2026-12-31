import { describe, expect, it } from "vitest";
import { createSeedState } from "@/data/seed";
import { stockLevelsForBranch } from "@/lib/stock";
import type { PosState, Product, Result, Sale, TaxGroup, UssdChannel } from "@/lib/types";
import { createPosStore, type PosStore, type SaleResult } from "@/state/pos-store";

type AnyResult = Result | SaleResult;

function makeStore(mutate?: (seed: PosState) => PosState): PosStore {
  const seed = createSeedState();
  return createPosStore(mutate ? mutate(seed) : seed, { persist: false, simulateNetwork: false });
}

function expectOk(result: AnyResult): asserts result is { ok: true } {
  if (!result.ok) throw new Error(`Expected ok, got error: ${result.error}`);
}

function errorOf(result: AnyResult): string {
  if (result.ok) throw new Error("Expected a failure result");
  return result.error;
}

function nonNull<T>(value: T | null | undefined, label = "value"): T {
  if (value === null || value === undefined) throw new Error(`Expected ${label} to exist`);
  return value;
}

function saleById(store: PosStore, saleId: string): Sale {
  return nonNull(
    store.getState().sales.find((sale) => sale.id === saleId),
    `sale ${saleId}`,
  );
}

function product(id: string, overrides: Partial<Product> = {}): Product {
  return {
    id,
    name: "Test product",
    categoryId: "cat-staples",
    unit: "pc",
    price: 1000,
    cost: 800,
    lowStock: 5,
    taxGroupId: "tax-vat18",
    glyph: "bag",
    active: true,
    ...overrides,
  };
}

describe("cart actions", () => {
  it("adds, merges, steps, edits and clears lines", () => {
    const store = makeStore();
    store.addToCart("p-potato", 500);
    store.addToCart("p-potato", 500);
    expect(store.getState().cart).toHaveLength(1);
    expect(store.getState().cart[0].qtyMilli).toBe(1000);
    expect(store.getState().cart[0].taxName).toBe("Exempt");

    store.addToCart("p-rice1", 1000);
    store.stepCartQty("p-potato", 1);
    expect(store.getState().cart.find((line) => line.productId === "p-potato")?.qtyMilli).toBe(1500);

    store.stepCartQty("p-potato", -1);
    store.stepCartQty("p-potato", -1);
    expect(store.getState().cart.find((line) => line.productId === "p-potato")?.qtyMilli).toBe(500);
    store.stepCartQty("p-potato", -1);
    expect(store.getState().cart.find((line) => line.productId === "p-potato")).toBeUndefined();

    store.setCartQty("p-rice1", 2500);
    expect(store.getState().cart[0].qtyMilli).toBe(2500);
    store.setCartQty("p-rice1", 0);
    expect(store.getState().cart).toHaveLength(0);

    store.addToCart("p-rice1", 1000);
    store.addToCart("not-a-product", 1000);
    store.addToCart("p-rice1", 0);
    expect(store.getState().cart).toHaveLength(1);

    store.setCartCustomer("  Claudine   Mukamana ");
    expect(store.getState().cartCustomer).toBe("Claudine Mukamana");
    store.clearCart();
    expect(store.getState().cart).toEqual([]);
    expect(store.getState().cartCustomer).toBeNull();

    store.setCartCustomer("   ");
    expect(store.getState().cartCustomer).toBeNull();
    store.removeCartLine("p-rice1");
    expect(store.getState().cart).toEqual([]);
  });
});

describe("USSD-QR payment intents", () => {
  it("freezes the cart into a pending intent and clears the till", () => {
    const store = makeStore();
    store.addToCart("p-potato", 2000); // 2 kg × 850 = 1,700 exactly
    const intentId = nonNull(store.createIntent("ch-mtn"), "intent id");
    const state = store.getState();
    const intent = nonNull(state.intents.find((item) => item.id === intentId));

    expect(intent.status).toBe("pending");
    expect(intent.branchId).toBe("br-kim");
    expect(intent.cashierId).toBe("u-aline");
    expect(intent.channelId).toBe("ch-mtn");
    expect(intent.channelLabel).toBe("MTN MoMoPay");
    expect(intent.accountName).toBe("NTANGO STAPLES LTD");
    expect(intent.recipient).toBe("123456");
    expect(intent.amount).toBe(1700);
    expect(intent.total).toBe(1700);
    expect(intent.ussd).toBe("*182*8*1*123456*1700#");
    expect(intent.lines).toHaveLength(1);
    expect(intent.lines[0]).toMatchObject({ productId: "p-potato", qtyMilli: 2000, lineTotal: 1700, unit: "kg" });
    expect(intent.cancelledAt).toBeNull();
    expect(intent.saleId).toBeNull();
    expect(state.cart).toEqual([]);
    expect(state.cartCustomer).toBeNull();
    expect(state.auditLog.at(-1)?.action).toBe("payment.intent");
  });

  it("refuses empty carts, inactive channels and unknown channels", () => {
    const store = makeStore();
    expect(store.createIntent("ch-mtn")).toBeNull();
    store.addToCart("p-potato", 1000);
    expect(store.createIntent("ch-mtn-p2p")).toBeNull(); // inactive by default
    expect(store.createIntent("missing")).toBeNull();
    expect(store.getState().cart).toHaveLength(1);
  });

  it("requires a real payer name before confirming", () => {
    const store = makeStore();
    store.addToCart("p-potato", 2000);
    const intentId = nonNull(store.createIntent("ch-mtn"));

    expect(errorOf(store.confirmIntent(intentId, "   "))).toBe("Enter the payer's name to confirm.");
    expect(store.getState().sales).toHaveLength(6);
    expect(store.getState().intents[0].status).toBe("pending");
    expect(store.getState().customers.find((c) => c.id === "cus-claudine")?.marks).toBe(8);
  });

  it("confirms once: records the sale, adds one mark, moves stock and links the receipt", () => {
    const store = makeStore();
    store.setCartCustomer("Claudine Mukamana");
    store.addToCart("p-potato", 2000);
    const intentId = nonNull(store.createIntent("ch-mtn"));
    expect(store.getState().intents[0].customerName).toBe("Claudine Mukamana");

    const result = store.confirmIntent(intentId, "  claudine   mukamana ");
    expectOk(result);
    const state = store.getState();
    const sale = saleById(store, result.saleId);
    const intent = nonNull(state.intents.find((item) => item.id === intentId));

    expect(intent.status).toBe("confirmed");
    expect(intent.saleId).toBe(result.saleId);
    expect(state.sales).toHaveLength(7);
    expect(sale.receiptNo).toBe("KIM-0004");
    expect(sale.customerName).toBe("Claudine Mukamana");
    expect(sale.total).toBe(1700);
    expect(sale.discount).toBe(0);
    expect(sale.marksAfter).toBe(9);
    expect(sale.synced).toBe(true);
    expect(sale.payment).toMatchObject({
      method: "ussd",
      channelId: "ch-mtn",
      channelLabel: "MTN MoMoPay",
      accountName: "NTANGO STAPLES LTD",
      ussd: "*182*8*1*123456*1700#",
      payerName: "Claudine Mukamana",
    });
    expect(state.customers.find((c) => c.id === "cus-claudine")?.marks).toBe(9);

    const kim = stockLevelsForBranch(state.stockMovements, "br-kim");
    expect(kim["p-potato"]).toBe(20000); // 22 kg opening − 2 kg sold
    const saleMove = state.stockMovements.at(-1);
    expect(saleMove).toMatchObject({ kind: "sale", branchId: "br-kim", productId: "p-potato", qtyMilli: -2000, saleId: sale.id });
    expect(state.auditLog.at(-1)?.action).toBe("payment.confirmed");

    // A confirmed QR can never be confirmed a second time.
    expect(errorOf(store.confirmIntent(intentId, "Someone Else"))).toBe("This payment was already confirmed.");
    expect(store.getState().sales).toHaveLength(7);
    expect(store.getState().customers.find((c) => c.id === "cus-claudine")?.marks).toBe(9);
    expect(store.getState().customers).toHaveLength(5);
  });

  it("creates a new customer for an unknown payer and reuses it next time", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000); // 700
    const first = store.confirmIntent(nonNull(store.createIntent("ch-mtn")), "  New   Payer ");
    expectOk(first);
    let state = store.getState();
    expect(state.customers).toHaveLength(6);
    expect(state.customers.at(-1)).toMatchObject({ name: "New Payer", marks: 1 });
    expect(saleById(store, first.saleId)).toMatchObject({ customerName: "New Payer", marksAfter: 1, receiptNo: "KIM-0004" });

    store.addToCart("p-soap", 1000); // 700
    const second = store.confirmIntent(nonNull(store.createIntent("ch-mtn")), "new payer");
    expectOk(second);
    state = store.getState();
    expect(state.customers).toHaveLength(6);
    expect(state.customers.find((c) => c.name === "New Payer")?.marks).toBe(2);
    const sale = saleById(store, second.saleId);
    expect(sale.customerName).toBe("New Payer");
    expect(sale.marksAfter).toBe(2);
    expect(sale.receiptNo).toBe("KIM-0005");
  });

  it("cancels a pending QR, logs it, returns its items to the cart and never lets it be confirmed", () => {
    const store = makeStore();
    store.setCartCustomer("Josiane Umutoni");
    store.addToCart("p-potato", 2000); // 1,700
    store.addToCart("p-beans", 1000); // 1,800
    const intentId = nonNull(store.createIntent("ch-mtn"));
    expect(store.getState().cart).toEqual([]);

    store.cancelIntent(intentId, { restore: true });
    let state = store.getState();
    const cancelled = nonNull(state.intents.find((item) => item.id === intentId));
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(cancelled.cancelledBy).toBe("u-aline");
    expect(state.cart.map((line) => [line.productId, line.qtyMilli])).toEqual([
      ["p-potato", 2000],
      ["p-beans", 1000],
    ]);
    expect(state.cartCustomer).toBe("Josiane Umutoni");
    expect(state.auditLog.at(-1)?.action).toBe("payment.cancelled");

    const cancelledAt = cancelled.cancelledAt;
    store.cancelIntent(intentId, { restore: true }); // second cancel is a no-op
    expect(store.getState().cart).toHaveLength(2);
    expect(store.getState().intents.find((item) => item.id === intentId)?.cancelledAt).toBe(cancelledAt);

    const marksBefore = store.getState().customers.find((c) => c.id === "cus-josiane")?.marks;
    expect(errorOf(store.confirmIntent(intentId, "Josiane Umutoni"))).toBe(
      "This QR was cancelled. It can never be confirmed.",
    );
    state = store.getState();
    expect(state.sales).toHaveLength(6);
    expect(state.customers.find((c) => c.id === "cus-josiane")?.marks).toBe(marksBefore);
    expect(stockLevelsForBranch(state.stockMovements, "br-kim")["p-potato"]).toBe(22000);
    expect(state.intents.find((item) => item.id === intentId)?.saleId).toBeNull();

    // Edit the returned cart and generate a fresh QR.
    store.addToCart("p-salt", 1000);
    const freshId = nonNull(store.createIntent("ch-mtn"));
    expect(freshId).not.toBe(intentId);
    const fresh = nonNull(store.getState().intents.find((item) => item.id === freshId));
    expect(fresh.status).toBe("pending");
    expect(fresh.amount).toBe(1700 + 1800 + 700);
    expect(store.getState().intents.find((item) => item.id === intentId)?.status).toBe("cancelled");
  });

  it("only restores the cart when the cancelled QR belongs to the active branch", () => {
    const store = makeStore();
    store.addToCart("p-potato", 2000);
    const intentId = nonNull(store.createIntent("ch-mtn"));

    expectOk(store.setActiveBranch("br-nya"));
    expect(store.getState().activeBranchId).toBe("br-nya");
    store.cancelIntent(intentId, { restore: true });

    const state = store.getState();
    expect(state.cart).toEqual([]);
    expect(state.intents[0].status).toBe("cancelled");
    expect(state.intents[0].cancelledBy).toBe("u-eric");
    expect(errorOf(store.confirmIntent(intentId, "Claudine Mukamana"))).toContain("cancelled");
  });

  it("cancels without restoring by default", () => {
    const store = makeStore();
    store.addToCart("p-potato", 2000);
    const intentId = nonNull(store.createIntent("ch-mtn"));
    store.cancelIntent(intentId);
    expect(store.getState().intents[0].status).toBe("cancelled");
    expect(store.getState().cart).toEqual([]);
  });

  it("returns a clear error for a missing intent", () => {
    const store = makeStore();
    expect(errorOf(store.confirmIntent("missing", "Payer"))).toBe("Payment request not found.");
  });
});

describe("offline sales and the outbox", () => {
  it("queues offline sales and syncs them on reconnect", () => {
    const store = makeStore();
    const seedLastSync = store.getState().device.lastSyncAt;
    store.setOfflineSim(true);
    expect(store.getState().device.online).toBe(false);

    store.addToCart("p-salt", 1000); // 700
    const result = store.completeCashSale(1000);
    expectOk(result);
    const sale = saleById(store, result.saleId);
    expect(sale.synced).toBe(false);
    expect(sale.payment).toEqual({ method: "cash", received: 1000, change: 300 });
    expect(store.getState().sales.filter((item) => !item.synced)).toHaveLength(1);

    // Syncing while offline does nothing.
    store.syncNow();
    expect(store.getState().sales.filter((item) => !item.synced)).toHaveLength(1);
    expect(store.getState().device.lastSyncAt).toBe(seedLastSync);

    // Reconnect: the queued sale is marked synced and the last sync time moves.
    store.setOfflineSim(false);
    expect(store.getState().device.online).toBe(true);
    expect(store.getState().device.syncing).toBe(false);
    expect(store.getState().sales.every((item) => item.synced)).toBe(true);
    expect(store.getState().device.lastSyncAt).not.toBe(seedLastSync);
    expect(store.getState().device.lastSyncAt).not.toBeNull();
  });

  it("queues an offline USSD confirmation too", () => {
    const store = makeStore();
    store.setOfflineSim(true);
    store.addToCart("p-soap", 1000);
    const intentId = nonNull(store.createIntent("ch-mtn"));
    const result = store.confirmIntent(intentId, "Offline Payer");
    expectOk(result);
    expect(saleById(store, result.saleId).synced).toBe(false);

    store.syncNow(); // still offline
    expect(saleById(store, result.saleId).synced).toBe(false);

    store.setOfflineSim(false); // reconnect triggers sync
    expect(saleById(store, result.saleId).synced).toBe(true);
  });

  it("follows browser online/offline events", () => {
    const store = makeStore();
    store.setBrowserOnline(false);
    expect(store.getState().device.online).toBe(false);
    store.addToCart("p-rice1", 1000);
    const result = store.completeCashSale(2200);
    expectOk(result);
    expect(saleById(store, result.saleId).synced).toBe(false);

    store.setBrowserOnline(true);
    expect(store.getState().device.online).toBe(true);
    expect(saleById(store, result.saleId).synced).toBe(true);
  });
});

describe("cash sales and loyalty", () => {
  it("validates the cash received and completes the sale", () => {
    const store = makeStore();
    expect(errorOf(store.completeCashSale(1000))).toBe("The cart is empty.");

    store.setCartCustomer("Claudine Mukamana");
    store.addToCart("p-rice25", 1000); // 38,500 → 5% loyalty = 36,575
    expect(errorOf(store.completeCashSale(30000))).toBe("Cash received must cover the total.");
    expect(errorOf(store.completeCashSale(36575.5))).toBe("Cash received must cover the total.");

    const result = store.completeCashSale(40000);
    expectOk(result);
    const state = store.getState();
    const sale = saleById(store, result.saleId);
    expect(sale.receiptNo).toBe("KIM-0004");
    expect(sale.subtotal).toBe(38500);
    expect(sale.discount).toBe(1925);
    expect(sale.loyaltyLabel).toBe("Loyalty 5%");
    expect(sale.total).toBe(36575);
    expect(sale.payment).toEqual({ method: "cash", received: 40000, change: 3425 });
    expect(sale.customerName).toBe("Claudine Mukamana");
    expect(sale.marksAfter).toBe(9);
    expect(sale.synced).toBe(true);
    expect(state.customers.find((c) => c.id === "cus-claudine")?.marks).toBe(9);
    expect(state.cart).toEqual([]);
    expect(state.cartCustomer).toBeNull();
    expect(stockLevelsForBranch(state.stockMovements, "br-kim")["p-rice25"]).toBe(7000);
    expect(state.auditLog.at(-1)?.action).toBe("sale.cash");
  });

  it("adds a mark per sale for an attached customer and none for walk-ins", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000);
    const walkIn = store.completeCashSale(700);
    expectOk(walkIn);
    expect(saleById(store, walkIn.saleId).customerName).toBeNull();
    expect(saleById(store, walkIn.saleId).marksAfter).toBeNull();

    store.setCartCustomer("Patrick Nshimiyimana"); // 1 mark
    store.addToCart("p-salt", 1000);
    const first = store.completeCashSale(700);
    expectOk(first);
    expect(saleById(store, first.saleId).marksAfter).toBe(2);

    store.setCartCustomer("patrick nshimiyimana");
    store.addToCart("p-salt", 1000);
    const second = store.completeCashSale(700);
    expectOk(second);
    expect(saleById(store, second.saleId).marksAfter).toBe(3);
    expect(store.getState().customers.find((c) => c.name === "Patrick Nshimiyimana")?.marks).toBe(3);
  });
});

describe("branch rules and plan limits", () => {
  it("blocks switching branch with a live cart, then binds the branch cashier", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000);
    expect(errorOf(store.setActiveBranch("br-nya"))).toBe("Finish or clear the cart before switching branch.");
    expect(store.getState().activeBranchId).toBe("br-kim");

    store.clearCart();
    expectOk(store.setActiveBranch("br-nya"));
    expect(store.getState().activeBranchId).toBe("br-nya");
    expect(store.getState().cashierId).toBe("u-eric");
    expectOk(store.setActiveBranch("br-nya"));
    expect(errorOf(store.setActiveBranch("br-missing"))).toBe("Branch not found.");
  });

  it("enforces the branch limit from the tenant flags", () => {
    const store = makeStore();
    const blocked = errorOf(store.addBranch({ name: "Gikondo", code: "GIK", address: "KK 15 Ave, Kigali" }));
    expect(blocked).toContain("3 branches");
    expect(blocked).toContain("A plan change is done by hand");
    expect(blocked).toContain("never blocked");
    expect(store.getState().branches).toHaveLength(3);

    const roomy = makeStore((seed) => ({
      ...seed,
      tenant: { ...seed.tenant, flags: { ...seed.tenant.flags, maxBranches: 4 } },
    }));
    expectOk(roomy.addBranch({ name: " Gikondo ", code: "gik", address: "KK 15 Ave, Kigali" }));
    const added = nonNull(roomy.getState().branches.at(-1));
    expect(added).toMatchObject({ name: "Gikondo", code: "GIK", address: "KK 15 Ave, Kigali", open: true });
    expect(errorOf(roomy.addBranch({ name: "Another", code: "GIK", address: "Somewhere" }))).toBe(
      "That branch code is already in use.",
    );
    expect(errorOf(roomy.addBranch({ name: "Another", code: "G1K!", address: "Somewhere" }))).toContain("Branch code is 2–4");
    expect(errorOf(roomy.addBranch({ name: "A", code: "GG", address: "Somewhere" }))).toBe("Branch name is required.");
    expect(errorOf(roomy.addBranch({ name: "Another", code: "GG", address: "No" }))).toBe("Add a short address or area.");
    expect(roomy.getState().auditLog.at(-1)?.action).toBe("branch.created");
  });

  it("blocks closing a branch with a cart, pending QR, or when it is the last one open", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000);
    expect(errorOf(store.closeBranch("br-kim"))).toBe("Clear the cart before closing the branch you are selling from.");

    // Move the pending QR problem onto Kimironko and sell from Remera.
    const intentId = nonNull(store.createIntent("ch-mtn"));
    expectOk(store.setActiveBranch("br-rem"));
    expect(errorOf(store.closeBranch("br-kim"))).toBe("Resolve pending QR payments for this branch before closing it.");
    store.cancelIntent(intentId);

    expectOk(store.closeBranch("br-kim"));
    expect(store.getState().branches.find((b) => b.id === "br-kim")?.open).toBe(false);
    expect(errorOf(store.closeBranch("br-kim"))).toBe("That branch is already closed.");
    expect(errorOf(store.setActiveBranch("br-kim"))).toBe("That branch is closed and read-only.");
    expect(errorOf(store.recordMovement({ branchId: "br-kim", productId: "p-rice25", kind: "receive", qtyMilli: 1000, reason: "Delivery" }))).toBe(
      "Closed branches are read-only in history.",
    );

    expectOk(store.closeBranch("br-nya"));
    expect(errorOf(store.closeBranch("br-rem"))).toBe("At least one branch must stay open to sell.");
    expect(store.getState().branches.filter((b) => b.open)).toHaveLength(1);
  });

  it("moves the active branch and cashier when closing the branch being sold from", () => {
    const store = makeStore();
    expectOk(store.closeBranch("br-kim"));
    const state = store.getState();
    expect(state.activeBranchId).toBe("br-nya");
    expect(state.cashierId).toBe("u-eric");
    expect(state.auditLog.at(-1)?.action).toBe("branch.closed");
  });

  it("never leaves a cancelled or pending QR blocking a closed branch", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000);
    const intentId = nonNull(store.createIntent("ch-rem" in {} ? "ch-rem" : "ch-mtn"));
    store.cancelIntent(intentId);
    expectOk(store.closeBranch("br-kim"));
    expect(store.getState().branches.find((b) => b.id === "br-kim")?.open).toBe(false);
  });
});

describe("staff and PINs", () => {
  it("adds cashiers with unique 4-digit PINs inside the seat limit", () => {
    const store = makeStore();
    expect(errorOf(store.addStaff({ name: "New One", branchId: "br-nya", pin: "1357" }))).toBe(
      "That PIN is already used by another active staff member.",
    );
    expect(errorOf(store.addStaff({ name: "New One", branchId: "br-nya", pin: "12a4" }))).toBe(
      "Cashier PIN must be exactly 4 digits.",
    );
    expect(errorOf(store.addStaff({ name: " ", branchId: "br-nya", pin: "9753" }))).toBe("Staff name is required.");

    expectOk(store.closeBranch("br-rem"));
    expect(errorOf(store.addStaff({ name: "Chantal", branchId: "br-rem", pin: "9753" }))).toBe(
      "Pick an open branch for this cashier.",
    );

    expectOk(store.addStaff({ name: "  Chantal   Mukeshimana ", branchId: "br-nya", pin: "9753" }));
    expectOk(store.addStaff({ name: "Fifth Person", branchId: "br-kim", pin: "9754" }));
    expect(store.getState().staff).toHaveLength(6);
    expect(store.getState().staff.at(-2)).toMatchObject({
      name: "Chantal Mukeshimana",
      role: "cashier",
      branchId: "br-nya",
      pin: "9753",
      active: true,
    });
    const blocked = errorOf(store.addStaff({ name: "Sixth Person", branchId: "br-kim", pin: "9755" }));
    expect(blocked).toContain("6 staff seats");
    expect(blocked).toContain("manual plan change");
    expect(store.getState().staff).toHaveLength(6);
    expect(store.getState().auditLog.some((entry) => entry.action === "staff.created")).toBe(true);
  });

  it("resets PINs with validation and deactivates/reactivates cashiers", () => {
    const store = makeStore();
    expect(errorOf(store.setStaffPin("u-aline", "123"))).toBe("Cashier PIN must be exactly 4 digits.");
    expect(errorOf(store.setStaffPin("u-aline", "1357"))).toBe("That PIN is already used by another active staff member.");
    expect(errorOf(store.setStaffPin("u-owner", "1234"))).toBe("Cashier not found.");
    expectOk(store.setStaffPin("u-aline", "9753"));
    expect(store.getState().staff.find((member) => member.id === "u-aline")?.pin).toBe("9753");
    expect(store.getState().auditLog.at(-1)?.action).toBe("staff.pin_reset");

    store.setStaffActive("u-aline", false);
    expect(store.getState().staff.find((member) => member.id === "u-aline")?.active).toBe(false);
    expect(store.getState().cashierId).toBe("u-eric");
    expect(store.getState().auditLog.at(-1)?.action).toBe("staff.deactivated");

    store.setStaffActive("u-aline", true);
    expect(store.getState().staff.find((member) => member.id === "u-aline")?.active).toBe(true);
    expect(store.getState().auditLog.at(-1)?.action).toBe("staff.activated");
  });
});

describe("catalogue, tax groups and bulk tax assignment", () => {
  it("creates, validates and edits products", () => {
    const store = makeStore();
    expectOk(
      store.saveProduct({
        id: "",
        name: "  Posho   flour 1 kg ",
        categoryId: "cat-staples",
        unit: "kg",
        price: 1200,
        cost: 950,
        lowStock: 6,
        taxGroupId: "tax-exempt",
        glyph: "bag",
        active: true,
      }),
    );
    let products = store.getState().products;
    expect(products).toHaveLength(21);
    expect(products.at(-1)).toMatchObject({
      name: "Posho flour 1 kg",
      price: 1200,
      unit: "kg",
      taxGroupId: "tax-exempt",
      active: true,
    });
    expect(products.at(-1)?.id).toMatch(/^p-/);
    expect(store.getState().auditLog.at(-1)?.action).toBe("product.created");

    expect(errorOf(store.saveProduct(product("", { name: " " })))).toBe("Product name is required.");
    expect(errorOf(store.saveProduct(product("", { price: 0 })))).toBe(
      "Unit price must be a whole number of RWF above zero.",
    );
    expect(errorOf(store.saveProduct(product("", { price: 1200.5 })))).toBe(
      "Unit price must be a whole number of RWF above zero.",
    );
    expect(errorOf(store.saveProduct(product("", { cost: -1 })))).toBe(
      "Cost per unit must be a whole number of RWF (0 or more).",
    );
    expect(errorOf(store.saveProduct(product("", { lowStock: -2 })))).toBe(
      "Low-stock level must be a whole number (0 or more).",
    );
    expect(errorOf(store.saveProduct(product("", { categoryId: "missing" })))).toBe("Pick a category.");
    expect(errorOf(store.saveProduct(product("", { taxGroupId: "missing" })))).toBe("Pick a tax group.");
    expect(store.getState().products).toHaveLength(21);

    const existing = nonNull(store.getState().products.find((item) => item.id === "p-oil1"));
    expectOk(store.saveProduct({ ...existing, price: 3600 }));
    products = store.getState().products;
    expect(products).toHaveLength(21);
    expect(products.find((item) => item.id === "p-oil1")?.price).toBe(3600);
    expect(store.getState().auditLog.at(-1)?.action).toBe("product.updated");
  });

  it("archives and restores products without deleting history", () => {
    const store = makeStore();
    store.setProductActive("p-oil1", false);
    expect(store.getState().products.find((item) => item.id === "p-oil1")?.active).toBe(false);
    expect(store.getState().products).toHaveLength(20);
    expect(store.getState().auditLog.at(-1)?.action).toBe("product.archived");

    // Archived products cannot be added to a new cart.
    store.addToCart("p-oil1", 1000);
    expect(store.getState().cart).toEqual([]);

    store.setProductActive("p-oil1", true);
    expect(store.getState().products.find((item) => item.id === "p-oil1")?.active).toBe(true);
    expect(store.getState().auditLog.at(-1)?.action).toBe("product.restored");
  });

  it("bulk assigns a tax group to selected products", () => {
    const store = makeStore();
    expect(errorOf(store.bulkAssignTax([], "tax-vat18"))).toBe("Select at least one product first.");
    expect(errorOf(store.bulkAssignTax(["p-rice25"], "missing"))).toBe("Pick a tax group.");
    expectOk(store.bulkAssignTax(["p-rice25", "p-rice1"], "tax-vat18"));
    const products = store.getState().products;
    expect(products.find((item) => item.id === "p-rice25")?.taxGroupId).toBe("tax-vat18");
    expect(products.find((item) => item.id === "p-rice1")?.taxGroupId).toBe("tax-vat18");
    expect(products.find((item) => item.id === "p-potato")?.taxGroupId).toBe("tax-exempt");
    expect(store.getState().auditLog.at(-1)).toMatchObject({ action: "product.tax_bulk" });
    expect(store.getState().auditLog.at(-1)?.detail).toContain("2 product(s)");
  });

  it("creates, validates and edits tax groups", () => {
    const store = makeStore();
    const group = (overrides: Partial<TaxGroup> = {}): TaxGroup => ({
      id: "",
      name: "Zero rated",
      rate: 0,
      mode: "inclusive",
      ...overrides,
    });
    expect(errorOf(store.saveTaxGroup(group({ name: " " })))).toBe("Tax group name is required.");
    expect(errorOf(store.saveTaxGroup(group({ rate: -1 })))).toBe("Tax rate must be a whole percentage between 0 and 100.");
    expect(errorOf(store.saveTaxGroup(group({ rate: 101 })))).toBe("Tax rate must be a whole percentage between 0 and 100.");
    expect(errorOf(store.saveTaxGroup(group({ rate: 17.5 })))).toBe("Tax rate must be a whole percentage between 0 and 100.");

    expectOk(store.saveTaxGroup(group()));
    let groups = store.getState().taxGroups;
    expect(groups).toHaveLength(3);
    expect(groups.at(-1)).toMatchObject({ name: "Zero rated", rate: 0, mode: "inclusive" });
    expect(groups.at(-1)?.id).toMatch(/^tax-/);
    expect(store.getState().auditLog.at(-1)?.action).toBe("tax.created");

    const exempt = nonNull(groups.find((item) => item.id === "tax-exempt"));
    expectOk(store.saveTaxGroup({ ...exempt, name: "Exempt staples", rate: 0, mode: "inclusive" }));
    groups = store.getState().taxGroups;
    expect(groups).toHaveLength(3);
    expect(groups.find((item) => item.id === "tax-exempt")?.name).toBe("Exempt staples");
    expect(store.getState().auditLog.at(-1)?.action).toBe("tax.updated");
  });
});

describe("stock movements", () => {
  it("receives and adjusts stock through audited movement rows", () => {
    const store = makeStore();
    expectOk(store.recordMovement({ branchId: "br-kim", productId: "p-potato", kind: "receive", qtyMilli: 10000, reason: "Delivery" }));
    let state = store.getState();
    expect(stockLevelsForBranch(state.stockMovements, "br-kim")["p-potato"]).toBe(32000);
    expect(state.stockMovements.at(-1)).toMatchObject({
      branchId: "br-kim",
      productId: "p-potato",
      kind: "receive",
      qtyMilli: 10000,
      reason: "Delivery",
      byStaffId: "u-aline",
    });
    expect(state.auditLog.at(-1)?.action).toBe("stock.receive");

    expectOk(store.recordMovement({ branchId: "br-kim", productId: "p-potato", kind: "adjust", qtyMilli: -3000, reason: "Count" }));
    state = store.getState();
    expect(stockLevelsForBranch(state.stockMovements, "br-kim")["p-potato"]).toBe(29000);
    expect(state.stockMovements.at(-1)).toMatchObject({ kind: "adjust", qtyMilli: -3000 });
    expect(state.auditLog.at(-1)?.action).toBe("stock.adjust");
    // Other branches are untouched.
    expect(stockLevelsForBranch(state.stockMovements, "br-nya")["p-potato"]).toBe(30000);
  });

  it("validates every movement", () => {
    const store = makeStore();
    expect(errorOf(store.recordMovement({ branchId: "br-missing", productId: "p-potato", kind: "receive", qtyMilli: 1000, reason: "Delivery" }))).toBe(
      "Branch not found.",
    );
    expect(errorOf(store.recordMovement({ branchId: "br-kim", productId: "missing", kind: "receive", qtyMilli: 1000, reason: "Delivery" }))).toBe(
      "Pick a product.",
    );
    expect(errorOf(store.recordMovement({ branchId: "br-kim", productId: "p-potato", kind: "receive", qtyMilli: 0, reason: "Delivery" }))).toBe(
      "Enter a quantity above zero.",
    );
    expect(errorOf(store.recordMovement({ branchId: "br-kim", productId: "p-potato", kind: "receive", qtyMilli: -1000, reason: "Delivery" }))).toBe(
      "Receiving must add stock.",
    );
    expect(errorOf(store.recordMovement({ branchId: "br-kim", productId: "p-potato", kind: "adjust", qtyMilli: 1000, reason: " " }))).toBe(
      "A short reason is required for every movement.",
    );
    expect(store.getState().stockMovements).toHaveLength(createSeedState().stockMovements.length);
  });
});

describe("USSD channels", () => {
  it("adds an inactive draft, validates it, and saves edits", () => {
    const store = makeStore();
    const id = store.addChannel();
    let state = store.getState();
    expect(state.channels).toHaveLength(5);
    const draft = nonNull(state.channels.find((channel) => channel.id === id));
    expect(draft).toMatchObject({ label: "New channel", active: false, template: "" });
    expect(draft.accountName).toBe("NTANGO STAPLES");
    expect(errorOf(store.saveChannel(draft))).toBe("Check the highlighted channel fields first.");
    expect(errorOf(store.saveChannel({ ...draft, id: "missing" }))).toBe("Channel not found.");

    const valid: UssdChannel = {
      ...draft,
      label: "Wallet X",
      recipientType: "merchant_code",
      recipient: "777888",
      template: "*999*1*{code}*{amount}#",
      accountName: "NTANGO STAPLES LTD",
      active: true,
    };
    expectOk(store.saveChannel(valid));
    state = store.getState();
    expect(state.channels.find((channel) => channel.id === id)).toMatchObject({ label: "Wallet X", active: true });
    expect(state.auditLog.at(-1)?.action).toBe("channel.updated");

    // Active valid channel is offered at the till; switching it off hides it.
    store.addToCart("p-salt", 1000);
    const intentId = nonNull(store.createIntent(id));
    store.cancelIntent(intentId);
    expectOk(store.saveChannel({ ...valid, active: false }));
    store.addToCart("p-salt", 1000);
    expect(store.createIntent(id)).toBeNull();
  });

  it("updates an existing channel template and account name", () => {
    const store = makeStore();
    const mtn = nonNull(store.getState().channels.find((channel) => channel.id === "ch-mtn"));
    expectOk(store.saveChannel({ ...mtn, template: "*128*1*{code}*{amount}#", accountName: "NTANGO STAPLES" }));
    const updated = nonNull(store.getState().channels.find((channel) => channel.id === "ch-mtn"));
    expect(updated.template).toBe("*128*1*{code}*{amount}#");
    store.addToCart("p-salt", 1000);
    const intentId = nonNull(store.createIntent("ch-mtn"));
    const intent = nonNull(store.getState().intents.find((item) => item.id === intentId));
    expect(intent.ussd).toBe("*128*1*123456*700#");
    expect(intent.accountName).toBe("NTANGO STAPLES");
  });
});

describe("receipt settings, loyalty rule and reset", () => {
  it("saves trimmed receipt settings and enforces a shop name", () => {
    const store = makeStore();
    const current = store.getState().receiptSettings;
    expectOk(
      store.saveReceiptSettings({
        ...current,
        shopName: "  Ntango Test  ",
        headerLine: "  Hello  ",
        footerLine: "  Bye  ",
        logoDataUrl: "data:image/png;base64,AAAA",
      }),
    );
    expect(store.getState().receiptSettings).toMatchObject({
      shopName: "Ntango Test",
      headerLine: "Hello",
      footerLine: "Bye",
      logoDataUrl: "data:image/png;base64,AAAA",
    });
    expect(errorOf(store.saveReceiptSettings({ ...current, shopName: "  " }))).toBe("Shop name is required on receipts.");
    expect(store.getState().auditLog.at(-1)?.action).toBe("receipt.settings");
  });

  it("gates receipt branding by plan flag", () => {
    const store = makeStore((seed) => ({
      ...seed,
      tenant: { ...seed.tenant, flags: { ...seed.tenant.flags, receiptBranding: false } },
    }));
    const current = store.getState().receiptSettings;
    expect(current.logoDataUrl).toBeNull();
    expectOk(store.saveReceiptSettings({ ...current, shopName: "No Logo Shop", logoDataUrl: "data:image/png;base64,AAAA" }));
    expect(store.getState().receiptSettings.shopName).toBe("No Logo Shop");
    expect(store.getState().receiptSettings.logoDataUrl).toBeNull();
  });

  it("validates and saves the single loyalty rule", () => {
    const store = makeStore();
    expectOk(store.saveLoyalty({ enabled: true, minMarks: 5, minBasket: 5000, type: "fixed", value: 250 }));
    expect(store.getState().loyalty).toEqual({ enabled: true, minMarks: 5, minBasket: 5000, type: "fixed", value: 250 });
    expect(store.getState().auditLog.at(-1)?.action).toBe("loyalty.updated");

    expect(errorOf(store.saveLoyalty({ enabled: true, minMarks: -1, minBasket: 5000, type: "percent", value: 5 }))).toBe(
      "Minimum marks must be a whole number (0 or more).",
    );
    expect(errorOf(store.saveLoyalty({ enabled: true, minMarks: 5, minBasket: 5000.5, type: "percent", value: 5 }))).toBe(
      "Minimum basket must be a whole number of RWF.",
    );
    expect(errorOf(store.saveLoyalty({ enabled: true, minMarks: 5, minBasket: 5000, type: "percent", value: 0 }))).toBe(
      "Percentage discount must be a whole number from 1 to 100.",
    );
    expect(errorOf(store.saveLoyalty({ enabled: true, minMarks: 5, minBasket: 5000, type: "fixed", value: -5 }))).toBe(
      "Fixed discount must be a whole number of RWF.",
    );
  });

  it("forces loyalty off when the plan flag is off", () => {
    const store = makeStore((seed) => ({
      ...seed,
      tenant: { ...seed.tenant, flags: { ...seed.tenant.flags, loyaltyDiscounts: false } },
    }));
    expectOk(store.saveLoyalty({ enabled: true, minMarks: 5, minBasket: 5000, type: "percent", value: 5 }));
    expect(store.getState().loyalty.enabled).toBe(false);
  });

  it("resets everything back to the sample shop", () => {
    const store = makeStore();
    store.hydrate();
    expect(store.getState().hydrated).toBe(true);
    store.addToCart("p-salt", 1000);
    expectOk(store.completeCashSale(1000));
    expectOk(store.addStaff({ name: "Temp Person", branchId: "br-nya", pin: "9754" }));
    expectOk(store.setStaffPin("u-aline", "9753"));
    expect(store.getState().sales).toHaveLength(7);
    expect(store.getState().staff).toHaveLength(5);

    store.resetAll();
    const state = store.getState();
    expect(state.sales).toHaveLength(6);
    expect(state.staff).toHaveLength(4);
    expect(state.staff.find((member) => member.id === "u-aline")?.pin).toBe("2468");
    expect(state.products).toHaveLength(20);
    expect(state.branches).toHaveLength(3);
    expect(state.cart).toEqual([]);
    expect(state.intents).toEqual([]);
    expect(state.auditLog).toEqual([]);
    expect(state.hydrated).toBe(true);
    expect(state.device.online).toBe(true);
  });
});
