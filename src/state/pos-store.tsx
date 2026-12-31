"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createSeedState } from "@/data/seed";
import {
  addCartLine,
  computeCartTotals,
  toSaleLines,
  type CartTotals,
} from "@/lib/cart";
import { formatRwf, unitStepMilli } from "@/lib/money";
import {
  applyCustomerMark,
  buildSale,
  buildSaleFromSnapshot,
  cleanCustomerName,
  customerForPricing,
  nextReceiptNo,
} from "@/lib/sales";
import { UNITS } from "@/lib/types";
import type {
  AuditEntry,
  Branch,
  CartLine,
  Category,
  Customer,
  LoyaltyRule,
  PaymentIntent,
  PosState,
  Product,
  ReceiptSettings,
  Result,
  Sale,
  Staff,
  StockMovement,
  TaxGroup,
  UssdChannel,
} from "@/lib/types";
import { mergeById } from "@/lib/merge";
import { isValidChannel, renderUssd } from "@/lib/ussd";

export const STORAGE_KEY = "ntangopos.v1.state";

export type SaleResult = { ok: true; saleId: string } | { ok: false; error: string };

/**
 * Domain collections produced by mapping a pull response. The sync engine
 * maps wire DTOs through src/api/mappers.ts and hands the result to
 * `applyServerData`, keeping the store free of API/wire types.
 */
export interface ServerDataInput {
  branchId: string;
  cashierId?: string | null;
  at: string;
  /** "replace" for the first full pull over the demo seed, "merge" for deltas. */
  mode: "replace" | "merge";
  branches: Branch[];
  staff: Staff[];
  taxGroups: TaxGroup[];
  categories: Category[];
  products: Product[];
  channels: UssdChannel[];
  customers: Customer[];
  /** productId -> last-known stock in milli-units for the pulled branch. */
  stockMilli: Record<string, number>;
}

export interface PosStore {
  getState: () => PosState;
  getServerState: () => PosState;
  subscribe: (listener: () => void) => () => void;
  hydrate: () => void;
  resetAll: () => void;
  // Backend sync bridge (driven by src/state/till-sync.ts)
  /** Pin the real branch/cashier identity from the session before first pull. */
  bindServerIdentity: (input: {
    branchId: string;
    cashierId: string;
    cashierName?: string | null;
    branchName?: string | null;
  }) => void;
  /** Replace (first pull) or upsert (delta) server collections + stock. */
  applyServerData: (input: ServerDataInput) => void;
  /** Mark device sales as confirmed by the server ids and reconcile stock. */
  markSalesSynced: (localSaleIds: string[], at: string) => void;
  setSyncError: (message: string | null) => void;
  setSyncActivity: (syncing: boolean) => void;
  /** Register the real sync handler invoked by the "Sync now" button/online. */
  registerSyncHandler: (handler: (() => void | Promise<void>) | null) => void;
  // Cart
  addToCart: (productId: string, qtyMilli: number) => void;
  setCartQty: (productId: string, qtyMilli: number) => void;
  stepCartQty: (productId: string, direction: 1 | -1) => void;
  removeCartLine: (productId: string) => void;
  clearCart: () => void;
  setCartCustomer: (name: string | null) => void;
  // Sales and payments
  createIntent: (channelId: string) => string | null;
  cancelIntent: (intentId: string, options?: { restore?: boolean }) => void;
  confirmIntent: (intentId: string, payerName: string) => SaleResult;
  completeCashSale: (received: number) => SaleResult;
  // Device / sync
  setOfflineSim: (offline: boolean) => void;
  setBrowserOnline: (online: boolean) => void;
  syncNow: () => void;
  // Branches and staff
  setActiveBranch: (branchId: string) => Result;
  addBranch: (input: { name: string; code: string; address: string }) => Result;
  closeBranch: (branchId: string) => Result;
  addStaff: (input: { name: string; branchId: string; pin: string }) => Result;
  setStaffPin: (staffId: string, pin: string) => Result;
  setStaffActive: (staffId: string, active: boolean) => void;
  // Catalogue
  saveProduct: (product: Product) => Result;
  setProductActive: (productId: string, active: boolean) => void;
  bulkAssignTax: (productIds: string[], taxGroupId: string) => Result;
  saveTaxGroup: (group: TaxGroup) => Result;
  // Stock
  recordMovement: (input: {
    branchId: string;
    productId: string;
    kind: "receive" | "adjust";
    qtyMilli: number;
    reason: string;
  }) => Result;
  // Channels, receipt settings, loyalty
  addChannel: () => string;
  saveChannel: (channel: UssdChannel) => Result;
  saveReceiptSettings: (settings: ReceiptSettings) => Result;
  saveLoyalty: (rule: LoyaltyRule) => Result;
}

export interface PosStoreOptions {
  persist?: boolean;
  simulateNetwork?: boolean;
  /**
   * When true the built-in simulated sync is disabled and `syncNow` delegates
   * to the handler registered by the real backend sync engine
   * (src/state/till-sync.ts). Defaults to false so the local-store unit tests
   * keep exercising the original reconnect simulation.
   */
  remoteSync?: boolean;
}

let idCounter = 0;

export function newId(prefix: string): string {
  idCounter += 1;
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return `${prefix}-${cryptoObj.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function safeUpper(value: string): string {
  return value.trim().toUpperCase();
}

export function createPosStore(initialState: PosState, options: PosStoreOptions = {}): PosStore {
  const persistEnabled = options.persist ?? false;
  const simulateNetwork = options.simulateNetwork ?? true;
  const remoteSync = options.remoteSync ?? false;

  let state: PosState = initialState;
  let browserOnline = true;
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  let syncHandler: (() => void | Promise<void>) | null = null;
  const listeners = new Set<() => void>();

  function emit() {
    for (const listener of listeners) listener();
  }

  function persist() {
    if (!persistEnabled || typeof window === "undefined") return;
    try {
      const saved: Record<string, unknown> = {
        ...state,
        deviceLastSyncAt: state.device.lastSyncAt,
      };
      delete saved.hydrated;
      delete saved.device;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Storage can be unavailable (private mode / quota). The app keeps working in memory.
    }
  }

  function commit(next: PosState, shouldPersist = true) {
    state = next;
    if (shouldPersist) persist();
    emit();
  }

  function update(recipe: (current: PosState) => PosState) {
    commit(recipe(state));
  }

  function withAudit(current: PosState, action: string, detail: string, byStaffId?: string): PosState {
    const entry: AuditEntry = {
      id: newId("aud"),
      at: nowIso(),
      byStaffId: byStaffId ?? resolveCashier(current).id,
      action,
      detail,
    };
    return { ...current, auditLog: [...current.auditLog, entry].slice(-200) };
  }

  function resolveCashier(current: PosState, branchId = current.activeBranchId): Staff {
    const currentStaff = current.staff.find((s) => s.id === current.cashierId && s.active);
    if (currentStaff && (currentStaff.branchId === null || currentStaff.branchId === branchId)) {
      return currentStaff;
    }
    return (
      current.staff.find((s) => s.role === "cashier" && s.active && s.branchId === branchId) ??
      current.staff.find((s) => s.role === "cashier" && s.active) ??
      current.staff.find((s) => s.role === "owner") ??
      current.staff[0]
    );
  }

  function saleMovementsFor(sale: Sale, byStaffId: string): StockMovement[] {
    return sale.lines.map((line) => ({
      id: newId("mv"),
      branchId: sale.branchId,
      productId: line.productId,
      qtyMilli: -line.qtyMilli,
      kind: "sale",
      reason: `Sale ${sale.receiptNo}`,
      byStaffId,
      at: sale.createdAt,
      saleId: sale.id,
    }));
  }

  function cartCustomerForPricing(current: PosState, customerName: string | null) {
    return customerForPricing(current.customers, customerName);
  }

  function stopSyncTimer() {
    if (syncTimer !== null) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
  }

  // ---------------------------------------------------------------- hydration + sync

  function hydrate() {
    if (state.hydrated) return;
    if (typeof window !== "undefined") {
      browserOnline = typeof navigator === "undefined" ? true : navigator.onLine !== false;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PosState> & { deviceLastSyncAt?: string | null };
          if (
            parsed &&
            typeof parsed === "object" &&
            parsed.tenant &&
            Array.isArray(parsed.products) &&
            Array.isArray(parsed.sales) &&
            Array.isArray(parsed.branches) &&
            Array.isArray(parsed.staff)
          ) {
            const { deviceLastSyncAt: savedLastSync, ...rest } = parsed;
            commit(
              {
                ...initialState,
                ...rest,
                device: {
                  online: browserOnline,
                  offlineSim: false,
                  lastSyncAt: typeof savedLastSync === "string" ? savedLastSync : null,
                  syncing: false,
                },
                hydrated: true,
              } as PosState,
              false,
            );
            return;
          }
        }
      } catch {
        // Corrupt or unavailable storage: fall back to the seed snapshot.
      }
    }
    commit(
      {
        ...state,
        device: {
          ...state.device,
          online: browserOnline,
          offlineSim: false,
          syncing: false,
        },
        hydrated: true,
      },
      false,
    );
  }

  function finishSync() {
    syncTimer = null;
    if (!state.device.online) {
      update((s) => ({ ...s, device: { ...s.device, syncing: false } }));
      return;
    }
    update((s) => ({
      ...s,
      sales: s.sales.map((sale) => (sale.synced ? sale : { ...sale, synced: true })),
      device: { ...s.device, syncing: false, lastSyncAt: nowIso() },
    }));
  }

  function syncNow() {
    // Real backend sync is owned by the till sync engine; the store only
    // bridges the "Sync now" button / reconnect event to it.
    if (remoteSync) {
      if (syncHandler) void syncHandler();
      return;
    }
    if (!state.device.online) return;
    if (state.device.syncing) return;
    const hasUnsynced = state.sales.some((sale) => !sale.synced);
    if (!hasUnsynced) {
      update((s) => ({ ...s, device: { ...s.device, syncing: false, lastSyncAt: nowIso() } }));
      return;
    }
    update((s) => ({ ...s, device: { ...s.device, syncing: true } }));
    if (simulateNetwork && typeof window !== "undefined") {
      syncTimer = setTimeout(finishSync, 650);
    } else {
      finishSync();
    }
  }

  function setOfflineSim(offline: boolean) {
    if (offline) stopSyncTimer();
    update((s) => ({
      ...s,
      device: {
        ...s.device,
        offlineSim: offline,
        online: browserOnline && !offline,
        syncing: offline ? false : s.device.syncing,
      },
    }));
    if (!offline && browserOnline) syncNow();
  }

  function setBrowserOnline(online: boolean) {
    browserOnline = online;
    if (!online) stopSyncTimer();
    update((s) => ({
      ...s,
      device: {
        ...s.device,
        online: online && !s.device.offlineSim,
        syncing: online && !s.device.offlineSim ? s.device.syncing : false,
      },
    }));
    if (online && !state.device.offlineSim) syncNow();
  }

  // ---------------------------------------------------------------- backend sync bridge

  function registerSyncHandler(handler: (() => void | Promise<void>) | null) {
    syncHandler = handler;
  }

  function bindServerIdentity(input: {
    branchId: string;
    cashierId: string;
    cashierName?: string | null;
    branchName?: string | null;
  }) {
    update((s) => {
      let branches = s.branches;
      if (!branches.some((branch) => branch.id === input.branchId)) {
        // Minimal stub so the till can sell with the real UUID branch before
        // the first pull replaces it with the server record.
        const stub: Branch = {
          id: input.branchId,
          name: input.branchName?.trim() || "Branch",
          code: "BR",
          address: "",
          open: true,
        };
        branches = [...branches, stub];
      }
      let staff = s.staff;
      if (!staff.some((member) => member.id === input.cashierId)) {
        const stub: Staff = {
          id: input.cashierId,
          name: input.cashierName?.trim() || "Cashier",
          role: "cashier",
          branchId: input.branchId,
          pin: null,
          active: true,
        };
        staff = [...staff, stub];
      }
      return {
        ...s,
        branches,
        staff,
        activeBranchId: input.branchId,
        cashierId: input.cashierId,
        device: { ...s.device, serverMode: true },
      };
    });
  }

  function applyServerData(input: ServerDataInput) {
    update((s) => {
      const merge = input.mode === "merge";
      const branches = merge ? mergeById(s.branches, input.branches) : input.branches;
      const staff = merge ? mergeById(s.staff, input.staff) : input.staff;
      const taxGroups = merge ? mergeById(s.taxGroups, input.taxGroups) : input.taxGroups;
      const categories = merge ? mergeById(s.categories, input.categories) : input.categories;
      const products = merge ? mergeById(s.products, input.products) : input.products;
      const channels = merge ? mergeById(s.channels, input.channels) : input.channels;
      const customers = merge ? mergeById(s.customers, input.customers) : input.customers;
      const activeBranchId = branches.some((branch) => branch.id === input.branchId)
        ? input.branchId
        : s.activeBranchId;
      const cashierId =
        input.cashierId && staff.some((member) => member.id === input.cashierId)
          ? input.cashierId
          : s.cashierId;
      return {
        ...s,
        branches,
        staff,
        taxGroups,
        categories,
        products,
        channels,
        customers,
        activeBranchId,
        cashierId,
        serverStock: { branchId: input.branchId, levels: input.stockMilli, at: input.at },
        device: {
          ...s.device,
          serverMode: true,
          lastPullAt: input.at,
          lastSyncAt: input.at,
          lastSyncError: null,
          syncing: false,
        },
      };
    });
  }

  function markSalesSynced(localSaleIds: string[], at: string) {
    if (localSaleIds.length === 0) return;
    const confirmed = new Set(localSaleIds);
    update((s) => {
      const sales = s.sales.map((sale) =>
        confirmed.has(sale.id) ? { ...sale, synced: true } : sale,
      );
      // Keep the till stock figure correct in the window before the next pull:
      // the server now knows these sales, so fold their quantities into the
      // last-known snapshot instead of subtracting them as pending anymore.
      let serverStock = s.serverStock ?? null;
      if (serverStock) {
        const levels = { ...serverStock.levels };
        for (const sale of s.sales) {
          if (!confirmed.has(sale.id) || sale.branchId !== serverStock.branchId) continue;
          for (const line of sale.lines) {
            levels[line.productId] = (levels[line.productId] ?? 0) - line.qtyMilli;
          }
        }
        serverStock = { ...serverStock, levels, at };
      }
      return {
        ...s,
        sales,
        serverStock,
        device: { ...s.device, lastPushAt: at, lastSyncAt: at, lastSyncError: null },
      };
    });
  }

  function setSyncError(message: string | null) {
    update((s) => ({ ...s, device: { ...s.device, lastSyncError: message } }));
  }

  function setSyncActivity(syncing: boolean) {
    if (state.device.syncing === syncing) return;
    update((s) => ({ ...s, device: { ...s.device, syncing } }));
  }

  function resetAll() {
    stopSyncTimer();
    syncHandler = null;
    if (persistEnabled && typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    const seed = createSeedState();
    commit(
      {
        ...seed,
        device: { ...seed.device, online: browserOnline, offlineSim: false, syncing: false },
        hydrated: true,
      },
      false,
    );
  }

  // ---------------------------------------------------------------- cart

  function addToCart(productId: string, qtyMilli: number) {
    if (!Number.isInteger(qtyMilli) || qtyMilli <= 0) return;
    update((s) => {
      const product = s.products.find((p) => p.id === productId && p.active);
      const tax = s.taxGroups.find((t) => t.id === product?.taxGroupId);
      if (!product || !tax) return s;
      const line: CartLine = {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        glyph: product.glyph,
        categoryId: product.categoryId,
        taxGroupId: tax.id,
        taxName: tax.name,
        taxRate: tax.rate,
        taxMode: tax.mode,
        unitPrice: product.price,
        qtyMilli,
      };
      return { ...s, cart: addCartLine(s.cart, line) };
    });
  }

  function setCartQty(productId: string, qtyMilli: number) {
    update((s) => {
      if (!Number.isInteger(qtyMilli) || qtyMilli <= 0) {
        return { ...s, cart: s.cart.filter((line) => line.productId !== productId) };
      }
      return {
        ...s,
        cart: s.cart.map((line) => (line.productId === productId ? { ...line, qtyMilli } : line)),
      };
    });
  }

  function stepCartQty(productId: string, direction: 1 | -1) {
    update((s) => {
      const line = s.cart.find((item) => item.productId === productId);
      if (!line) return s;
      const next = line.qtyMilli + direction * unitStepMilli(line.unit);
      if (next <= 0) {
        return { ...s, cart: s.cart.filter((item) => item.productId !== productId) };
      }
      return {
        ...s,
        cart: s.cart.map((item) => (item.productId === productId ? { ...item, qtyMilli: next } : item)),
      };
    });
  }

  function removeCartLine(productId: string) {
    update((s) => ({ ...s, cart: s.cart.filter((line) => line.productId !== productId) }));
  }

  function clearCart() {
    update((s) => ({ ...s, cart: [], cartCustomer: null }));
  }

  function setCartCustomer(name: string | null) {
    const clean = name ? cleanCustomerName(name) : "";
    update((s) => ({ ...s, cartCustomer: clean ? clean : null }));
  }

  // ---------------------------------------------------------------- payments + sales

  function createIntent(channelId: string): string | null {
    const channel = state.channels.find((c) => c.id === channelId && c.active);
    if (!channel || !isValidChannel(channel)) return null;
    if (state.cart.length === 0) return null;

    const totals = computeCartTotals(state.cart, {
      loyalty: state.loyalty,
      customer: cartCustomerForPricing(state, state.cartCustomer),
    });
    if (totals.total <= 0) return null;

    const intent: PaymentIntent = {
      id: newId("pay"),
      branchId: state.activeBranchId,
      cashierId: resolveCashier(state).id,
      channelId: channel.id,
      channelLabel: channel.label,
      accountName: channel.accountName,
      recipient: channel.recipient,
      ussd: renderUssd(channel.template, channel, totals.total),
      amount: totals.total,
      lines: toSaleLines(totals),
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxAdded: totals.taxAdded,
      total: totals.total,
      taxBreakdown: totals.taxBreakdown,
      loyaltyLabel: totals.loyaltyLabel,
      customerName: state.cartCustomer ? cleanCustomerName(state.cartCustomer) : null,
      status: "pending",
      createdAt: nowIso(),
      cancelledAt: null,
      cancelledBy: null,
      saleId: null,
    };

    update((s) =>
      withAudit(
        { ...s, intents: [...s.intents, intent], cart: [], cartCustomer: null },
        "payment.intent",
        `${channel.label} QR for ${formatRwf(totals.total)} RWF`,
      ),
    );
    return intent.id;
  }

  function cancelIntent(intentId: string, cancelOptions: { restore?: boolean } = {}) {
    const intent = state.intents.find((item) => item.id === intentId);
    if (!intent || intent.status !== "pending") return;

    let nextCart = state.cart;
    let nextCustomer = state.cartCustomer;
    if (cancelOptions.restore && intent.branchId === state.activeBranchId) {
      for (const line of intent.lines) {
        const product = state.products.find((p) => p.id === line.productId);
        const tax = state.taxGroups.find((t) => t.id === product?.taxGroupId);
        nextCart = addCartLine(nextCart, {
          productId: line.productId,
          name: line.name,
          unit: line.unit,
          glyph: product?.glyph ?? "bag",
          categoryId: line.categoryId,
          taxGroupId: tax?.id ?? "",
          taxName: line.taxName,
          taxRate: line.taxRate,
          taxMode: line.taxMode,
          unitPrice: line.unitPrice,
          qtyMilli: line.qtyMilli,
        });
      }
      if (!nextCustomer && intent.customerName) nextCustomer = intent.customerName;
    }

    const at = nowIso();
    update((s) =>
      withAudit(
        {
          ...s,
          cart: nextCart,
          cartCustomer: nextCustomer,
          intents: s.intents.map((item) =>
            item.id === intentId
              ? { ...item, status: "cancelled", cancelledAt: at, cancelledBy: resolveCashier(s).id }
              : item,
          ),
        },
        "payment.cancelled",
        `${intent.channelLabel} QR for ${formatRwf(intent.total)} RWF cancelled — never confirmable`,
      ),
    );
  }

  function confirmIntent(intentId: string, payerName: string): SaleResult {
    const intent = state.intents.find((item) => item.id === intentId);
    if (!intent) return { ok: false, error: "Payment request not found." };
    if (intent.status === "cancelled") {
      return { ok: false, error: "This QR was cancelled. It can never be confirmed." };
    }
    if (intent.status !== "pending") {
      return { ok: false, error: "This payment was already confirmed." };
    }
    const name = cleanCustomerName(payerName);
    if (!name) return { ok: false, error: "Enter the payer's name to confirm." };

    const branch = state.branches.find((b) => b.id === intent.branchId);
    if (!branch) return { ok: false, error: "Branch not found." };
    if (!branch.open) return { ok: false, error: "This branch is closed and read-only." };

    const createdAt = nowIso();
    const mark = applyCustomerMark(state.customers, name, newId("cus"));
    const cashier = state.staff.find((s) => s.id === intent.cashierId) ?? resolveCashier(state);
    const receiptNo = nextReceiptNo(state.sales, branch);
    const saleId = newId("sale");
    const sale = buildSaleFromSnapshot({
      id: saleId,
      receiptNo,
      branch,
      cashier,
      customerName: mark.customerName,
      snapshot: {
        lines: intent.lines,
        subtotal: intent.subtotal,
        discount: intent.discount,
        taxAdded: intent.taxAdded,
        total: intent.total,
        taxBreakdown: intent.taxBreakdown,
        loyaltyLabel: intent.loyaltyLabel,
      },
      payment: {
        method: "ussd",
        channelId: intent.channelId,
        channelLabel: intent.channelLabel,
        accountName: intent.accountName,
        ussd: intent.ussd,
        payerName: mark.customerName,
        confirmedAt: createdAt,
      },
      createdAt,
      synced: state.device.online,
      marksAfter: mark.marksAfter,
    });
    const movements = saleMovementsFor(sale, cashier.id);

    update((s) =>
      withAudit(
        {
          ...s,
          customers: mark.customers,
          sales: [...s.sales, sale],
          stockMovements: [...s.stockMovements, ...movements],
          intents: s.intents.map((item) =>
            item.id === intentId ? { ...item, status: "confirmed", saleId } : item,
          ),
        },
        "payment.confirmed",
        `${receiptNo} · ${intent.channelLabel} · ${formatRwf(intent.total)} RWF · payer ${mark.customerName}`,
      ),
    );
    return { ok: true, saleId };
  }

  function completeCashSale(received: number): SaleResult {
    if (state.cart.length === 0) return { ok: false, error: "The cart is empty." };
    const branch = state.branches.find((b) => b.id === state.activeBranchId);
    if (!branch || !branch.open) return { ok: false, error: "This branch is closed." };

    const totals: CartTotals = computeCartTotals(state.cart, {
      loyalty: state.loyalty,
      customer: cartCustomerForPricing(state, state.cartCustomer),
    });
    if (!Number.isInteger(received) || received < totals.total) {
      return { ok: false, error: "Cash received must cover the total." };
    }

    const payername = state.cartCustomer ? cleanCustomerName(state.cartCustomer) : "";
    const mark = payername ? applyCustomerMark(state.customers, payername, newId("cus")) : null;
    const cashier = resolveCashier(state);
    const receiptNo = nextReceiptNo(state.sales, branch);
    const saleId = newId("sale");
    const sale = buildSale({
      id: saleId,
      receiptNo,
      branch,
      cashier,
      customerName: mark ? mark.customerName : null,
      totals,
      payment: { method: "cash", received, change: received - totals.total },
      createdAt: nowIso(),
      synced: state.device.online,
      marksAfter: mark ? mark.marksAfter : null,
    });
    const movements = saleMovementsFor(sale, cashier.id);

    update((s) =>
      withAudit(
        {
          ...s,
          customers: mark ? mark.customers : s.customers,
          sales: [...s.sales, sale],
          stockMovements: [...s.stockMovements, ...movements],
          cart: [],
          cartCustomer: null,
        },
        "sale.cash",
        `${receiptNo} · ${formatRwf(totals.total)} RWF cash${mark ? ` · ${mark.customerName}` : ""}`,
      ),
    );
    return { ok: true, saleId };
  }

  // ---------------------------------------------------------------- branches + staff

  function setActiveBranch(branchId: string): Result {
    const branch = state.branches.find((b) => b.id === branchId);
    if (!branch) return { ok: false, error: "Branch not found." };
    if (!branch.open) return { ok: false, error: "That branch is closed and read-only." };
    if (branchId === state.activeBranchId) return { ok: true };
    if (state.cart.length > 0) {
      return { ok: false, error: "Finish or clear the cart before switching branch." };
    }
    update((s) => {
      const cashier = s.staff.find(
        (st) => st.role === "cashier" && st.active && st.branchId === branchId,
      );
      return {
        ...s,
        activeBranchId: branchId,
        cashierId: cashier ? cashier.id : s.cashierId,
        cartCustomer: null,
      };
    });
    return { ok: true };
  }

  function addBranch(input: { name: string; code: string; address: string }): Result {
    const name = input.name.trim();
    const code = safeUpper(input.code);
    const address = input.address.trim();
    if (name.length < 2) return { ok: false, error: "Branch name is required." };
    if (!/^[A-Z0-9]{2,4}$/.test(code)) {
      return { ok: false, error: "Branch code is 2–4 letters or digits (used on receipts, e.g. KIM)." };
    }
    if (state.branches.some((b) => b.code === code)) {
      return { ok: false, error: "That branch code is already in use." };
    }
    if (address.length < 3) return { ok: false, error: "Add a short address or area." };
    if (state.branches.length >= state.tenant.flags.maxBranches) {
      return {
        ok: false,
        error: `Your plan includes ${state.tenant.flags.maxBranches} branches. A plan change is done by hand — selling, sync and basic export are never blocked.`,
      };
    }
    const branch: Branch = { id: newId("br"), name, code, address, open: true };
    update((s) => withAudit({ ...s, branches: [...s.branches, branch] }, "branch.created", `${name} (${code})`));
    return { ok: true };
  }

  function closeBranch(branchId: string): Result {
    const branch = state.branches.find((b) => b.id === branchId);
    if (!branch) return { ok: false, error: "Branch not found." };
    if (!branch.open) return { ok: false, error: "That branch is already closed." };
    const otherOpen = state.branches.filter((b) => b.open && b.id !== branchId);
    if (otherOpen.length === 0) return { ok: false, error: "At least one branch must stay open to sell." };
    if (branchId === state.activeBranchId && state.cart.length > 0) {
      return { ok: false, error: "Clear the cart before closing the branch you are selling from." };
    }
    if (state.intents.some((i) => i.branchId === branchId && i.status === "pending")) {
      return { ok: false, error: "Resolve pending QR payments for this branch before closing it." };
    }
    update((s) => {
      const branches = s.branches.map((b) => (b.id === branchId ? { ...b, open: false } : b));
      let activeBranchId = s.activeBranchId;
      let cashierId = s.cashierId;
      let cartCustomer = s.cartCustomer;
      if (activeBranchId === branchId) {
        const fallback = branches.find((b) => b.open)!;
        activeBranchId = fallback.id;
        const cashier = s.staff.find(
          (st) => st.role === "cashier" && st.active && st.branchId === fallback.id,
        );
        if (cashier) cashierId = cashier.id;
        cartCustomer = null;
      }
      return withAudit(
        { ...s, branches, activeBranchId, cashierId, cartCustomer },
        "branch.closed",
        `${branch.name} (${branch.code}) — read-only in history`,
      );
    });
    return { ok: true };
  }

  function addStaff(input: { name: string; branchId: string; pin: string }): Result {
    const name = cleanCustomerName(input.name);
    const pin = input.pin.trim();
    if (name.length < 2) return { ok: false, error: "Staff name is required." };
    const branch = state.branches.find((b) => b.id === input.branchId);
    if (!branch || !branch.open) return { ok: false, error: "Pick an open branch for this cashier." };
    if (!/^\d{4}$/.test(pin)) return { ok: false, error: "Cashier PIN must be exactly 4 digits." };
    const allStaff = [...state.staff, { id: "pending", pin } as Staff];
    if (allStaff.some((st) => st.active && st.pin === pin)) {
      return { ok: false, error: "That PIN is already used by another active staff member." };
    }
    if (state.staff.length >= state.tenant.flags.maxUsers) {
      return {
        ok: false,
        error: `Your plan includes ${state.tenant.flags.maxUsers} staff seats. Deactivate someone or ask for a manual plan change — this never blocks selling.`,
      };
    }
    const member: Staff = {
      id: newId("u"),
      name,
      role: "cashier",
      branchId: input.branchId,
      pin,
      active: true,
    };
    update((s) =>
      withAudit({ ...s, staff: [...s.staff, member] }, "staff.created", `${name} · ${branch.name}`),
    );
    return { ok: true };
  }

  function setStaffPin(staffId: string, pinInput: string): Result {
    const member = state.staff.find((s) => s.id === staffId && s.role === "cashier");
    if (!member) return { ok: false, error: "Cashier not found." };
    const pin = pinInput.trim();
    if (!/^\d{4}$/.test(pin)) return { ok: false, error: "Cashier PIN must be exactly 4 digits." };
    if (state.staff.some((s) => s.id !== staffId && s.active && s.pin === pin)) {
      return { ok: false, error: "That PIN is already used by another active staff member." };
    }
    update((s) =>
      withAudit(
        { ...s, staff: s.staff.map((st) => (st.id === staffId ? { ...st, pin } : st)) },
        "staff.pin_reset",
        `${member.name} PIN reset`,
      ),
    );
    return { ok: true };
  }

  function setStaffActive(staffId: string, active: boolean) {
    update((s) => {
      const member = s.staff.find((st) => st.id === staffId && st.role === "cashier");
      if (!member) return s;
      const staff = s.staff.map((st) => (st.id === staffId ? { ...st, active } : st));
      let cashierId = s.cashierId;
      if (!active && cashierId === staffId) {
        const replacement =
          staff.find((st) => st.role === "cashier" && st.active && st.branchId === s.activeBranchId) ??
          staff.find((st) => st.role === "cashier" && st.active) ??
          staff.find((st) => st.role === "owner");
        if (replacement) cashierId = replacement.id;
      }
      return withAudit(
        { ...s, staff, cashierId },
        active ? "staff.activated" : "staff.deactivated",
        member.name,
        "u-owner",
      );
    });
  }

  // ---------------------------------------------------------------- catalogue

  function saveProduct(input: Product): Result {
    const name = cleanCustomerName(input.name);
    if (name.length < 2) return { ok: false, error: "Product name is required." };
    if (!UNITS.includes(input.unit)) return { ok: false, error: "Pick a unit." };
    if (!Number.isInteger(input.price) || input.price <= 0) {
      return { ok: false, error: "Unit price must be a whole number of RWF above zero." };
    }
    if (!Number.isInteger(input.cost) || input.cost < 0) {
      return { ok: false, error: "Cost per unit must be a whole number of RWF (0 or more)." };
    }
    if (!Number.isInteger(input.lowStock) || input.lowStock < 0) {
      return { ok: false, error: "Low-stock level must be a whole number (0 or more)." };
    }
    if (!state.categories.some((c) => c.id === input.categoryId)) {
      return { ok: false, error: "Pick a category." };
    }
    if (!state.taxGroups.some((t) => t.id === input.taxGroupId)) {
      return { ok: false, error: "Pick a tax group." };
    }
    const existing = state.products.find((p) => p.id === input.id);
    const product: Product = { ...input, id: existing ? existing.id : input.id || newId("p"), name };
    update((s) =>
      withAudit(
        {
          ...s,
          products: existing
            ? s.products.map((p) => (p.id === existing.id ? product : p))
            : [...s.products, product],
        },
        existing ? "product.updated" : "product.created",
        `${name} · ${formatRwf(product.price)} RWF / ${product.unit}`,
      ),
    );
    return { ok: true };
  }

  function setProductActive(productId: string, active: boolean) {
    update((s) => {
      const product = s.products.find((p) => p.id === productId);
      if (!product) return s;
      return withAudit(
        {
          ...s,
          products: s.products.map((p) => (p.id === productId ? { ...p, active } : p)),
        },
        active ? "product.restored" : "product.archived",
        product.name,
      );
    });
  }

  function bulkAssignTax(productIds: string[], taxGroupId: string): Result {
    if (productIds.length === 0) return { ok: false, error: "Select at least one product first." };
    const tax = state.taxGroups.find((t) => t.id === taxGroupId);
    if (!tax) return { ok: false, error: "Pick a tax group." };
    const selected = new Set(productIds);
    update((s) =>
      withAudit(
        {
          ...s,
          products: s.products.map((p) => (selected.has(p.id) ? { ...p, taxGroupId } : p)),
        },
        "product.tax_bulk",
        `${selected.size} product(s) → ${tax.name}`,
      ),
    );
    return { ok: true };
  }

  function saveTaxGroup(input: TaxGroup): Result {
    const name = input.name.trim();
    if (name.length < 2) return { ok: false, error: "Tax group name is required." };
    if (!Number.isInteger(input.rate) || input.rate < 0 || input.rate > 100) {
      return { ok: false, error: "Tax rate must be a whole percentage between 0 and 100." };
    }
    if (input.mode !== "inclusive" && input.mode !== "exclusive") {
      return { ok: false, error: "Tax mode must be inclusive or exclusive." };
    }
    const existing = state.taxGroups.find((t) => t.id === input.id);
    const group: TaxGroup = {
      ...input,
      id: existing ? existing.id : input.id || newId("tax"),
      name,
    };
    update((s) =>
      withAudit(
        {
          ...s,
          taxGroups: existing
            ? s.taxGroups.map((t) => (t.id === existing.id ? group : t))
            : [...s.taxGroups, group],
        },
        existing ? "tax.updated" : "tax.created",
        `${name} · ${group.rate}% ${group.mode}`,
      ),
    );
    return { ok: true };
  }

  // ---------------------------------------------------------------- stock

  function recordMovement(input: {
    branchId: string;
    productId: string;
    kind: "receive" | "adjust";
    qtyMilli: number;
    reason: string;
  }): Result {
    const branch = state.branches.find((b) => b.id === input.branchId);
    if (!branch) return { ok: false, error: "Branch not found." };
    if (!branch.open) return { ok: false, error: "Closed branches are read-only in history." };
    const product = state.products.find((p) => p.id === input.productId);
    if (!product) return { ok: false, error: "Pick a product." };
    if (!Number.isInteger(input.qtyMilli) || input.qtyMilli === 0) {
      return { ok: false, error: "Enter a quantity above zero." };
    }
    if (input.kind === "receive" && input.qtyMilli < 0) {
      return { ok: false, error: "Receiving must add stock." };
    }
    const reason = input.reason.trim();
    if (reason.length < 3) return { ok: false, error: "A short reason is required for every movement." };
    const by = resolveCashier(state, input.branchId);
    const movement: StockMovement = {
      id: newId("mv"),
      branchId: input.branchId,
      productId: input.productId,
      qtyMilli: input.qtyMilli,
      kind: input.kind,
      reason,
      byStaffId: by.id,
      at: nowIso(),
    };
    update((s) =>
      withAudit(
        { ...s, stockMovements: [...s.stockMovements, movement] },
        input.kind === "receive" ? "stock.receive" : "stock.adjust",
        `${product.name} ${input.qtyMilli > 0 ? "+" : ""}${input.qtyMilli / 1000} ${product.unit} · ${branch.name} · ${reason}`,
      ),
    );
    return { ok: true };
  }

  // ---------------------------------------------------------------- channels + settings

  function addChannel(): string {
    const channel: UssdChannel = {
      id: newId("ch"),
      label: "New channel",
      recipientType: "merchant_code",
      recipient: "",
      template: "",
      accountName: state.receiptSettings.shopName.toUpperCase(),
      active: false,
      note: "",
    };
    update((s) =>
      withAudit({ ...s, channels: [...s.channels, channel] }, "channel.created", "New channel draft"),
    );
    return channel.id;
  }

  function saveChannel(input: UssdChannel): Result {
    const existing = state.channels.find((c) => c.id === input.id);
    if (!existing) return { ok: false, error: "Channel not found." };
    const channel: UssdChannel = {
      ...input,
      label: input.label.trim(),
      recipient: input.recipient.trim(),
      template: input.template.trim(),
      accountName: input.accountName.trim(),
      note: input.note.trim(),
    };
    if (!isValidChannel(channel)) {
      return { ok: false, error: "Check the highlighted channel fields first." };
    }
    update((s) =>
      withAudit(
        { ...s, channels: s.channels.map((c) => (c.id === channel.id ? channel : c)) },
        "channel.updated",
        `${channel.label} · ${channel.active ? "active" : "inactive"} · ${channel.template}`,
      ),
    );
    return { ok: true };
  }

  function saveReceiptSettings(settings: ReceiptSettings): Result {
    const shopName = settings.shopName.trim();
    if (shopName.length < 2) return { ok: false, error: "Shop name is required on receipts." };
    const next: ReceiptSettings = {
      ...settings,
      shopName,
      headerLine: settings.headerLine.trim(),
      footerLine: settings.footerLine.trim(),
      phone: settings.phone.trim(),
      address: settings.address.trim(),
      tin: settings.tin.trim(),
      logoDataUrl: state.tenant.flags.receiptBranding ? settings.logoDataUrl : state.receiptSettings.logoDataUrl,
    };
    update((s) => withAudit({ ...s, receiptSettings: next }, "receipt.settings", shopName));
    return { ok: true };
  }

  function saveLoyalty(rule: LoyaltyRule): Result {
    if (!Number.isInteger(rule.minMarks) || rule.minMarks < 0) {
      return { ok: false, error: "Minimum marks must be a whole number (0 or more)." };
    }
    if (!Number.isInteger(rule.minBasket) || rule.minBasket < 0) {
      return { ok: false, error: "Minimum basket must be a whole number of RWF." };
    }
    if (rule.type === "percent") {
      if (!Number.isInteger(rule.value) || rule.value < 1 || rule.value > 100) {
        return { ok: false, error: "Percentage discount must be a whole number from 1 to 100." };
      }
    } else if (!Number.isInteger(rule.value) || rule.value < 0) {
      return { ok: false, error: "Fixed discount must be a whole number of RWF." };
    }
    const next: LoyaltyRule = {
      ...rule,
      enabled: state.tenant.flags.loyaltyDiscounts ? rule.enabled : false,
    };
    update((s) =>
      withAudit(
        { ...s, loyalty: next },
        "loyalty.updated",
        `${next.enabled ? "On" : "Off"} · ${next.minMarks}+ marks · ${formatRwf(next.minBasket)} RWF basket · ${next.type === "percent" ? `${next.value}%` : `${formatRwf(next.value)} RWF`} off`,
      ),
    );
    return { ok: true };
  }

  return {
    getState: () => state,
    getServerState: () => initialState,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    resetAll,
    bindServerIdentity,
    applyServerData,
    markSalesSynced,
    setSyncError,
    setSyncActivity,
    registerSyncHandler,
    addToCart,
    setCartQty,
    stepCartQty,
    removeCartLine,
    clearCart,
    setCartCustomer,
    createIntent,
    cancelIntent,
    confirmIntent,
    completeCashSale,
    setOfflineSim,
    setBrowserOnline,
    syncNow,
    setActiveBranch,
    addBranch,
    closeBranch,
    addStaff,
    setStaffPin,
    setStaffActive,
    saveProduct,
    setProductActive,
    bulkAssignTax,
    saveTaxGroup,
    recordMovement,
    addChannel,
    saveChannel,
    saveReceiptSettings,
    saveLoyalty,
  };
}

/**
 * Default browser store: persists the working snapshot. Real backend sync is
 * driven by the till sync engine (src/state/till-sync.ts) through the handler
 * bridge, so the store's old timer-based "mark everything synced" simulation
 * is disabled here. Unit tests build their own store with the simulation on.
 */
export const defaultPosStore = createPosStore(createSeedState(), {
  persist: true,
  simulateNetwork: false,
  remoteSync: true,
});

const PosStoreContext = createContext<PosStore | null>(null);

export function PosProvider({
  children,
  store,
}: {
  children: ReactNode;
  store?: PosStore;
}) {
  const resolved = store ?? defaultPosStore;

  useEffect(() => {
    resolved.hydrate();
    const handleOnline = () => resolved.setBrowserOnline(true);
    const handleOffline = () => resolved.setBrowserOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [resolved]);

  return <PosStoreContext value={resolved}>{children}</PosStoreContext>;
}

export function usePosStore(): PosStore {
  const store = useContext(PosStoreContext);
  if (!store) throw new Error("usePosStore must be used inside <PosProvider>");
  return store;
}

export function usePosState(): PosState {
  const store = usePosStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getServerState);
}

export function usePos(): { state: PosState; store: PosStore } {
  return { state: usePosState(), store: usePosStore() };
}
