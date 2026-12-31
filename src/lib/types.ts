// Shared domain types for the NtangoPOS V1 frontend.
// The shapes mirror the planned API contract so screens can be wired to the
// backend later without rewriting components.

export type GlyphKey =
  | "sack"
  | "potato"
  | "beans"
  | "bag"
  | "bottle"
  | "cube"
  | "tomato"
  | "onion"
  | "banana"
  | "eggs"
  | "milk"
  | "soap"
  | "roll"
  | "candle";

export const UNITS = [
  "kg",
  "L",
  "pc",
  "box",
  "bag",
  "bottle",
  "bar",
  "pack",
  "sachet",
] as const;

export type Unit = (typeof UNITS)[number];

export type TaxMode = "inclusive" | "exclusive";

export interface Category {
  id: string;
  name: string;
}

export interface TaxGroup {
  id: string;
  name: string;
  rate: number;
  mode: TaxMode;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  unit: Unit;
  price: number;
  cost: number;
  lowStock: number;
  taxGroupId: string;
  glyph: GlyphKey;
  active: boolean;
}

export type StaffRole = "owner" | "cashier";

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  open: boolean;
}

export interface Staff {
  id: string;
  name: string;
  role: StaffRole;
  branchId: string | null;
  pin: string | null;
  active: boolean;
}

export type RecipientType = "merchant_code" | "phone";

export interface UssdChannel {
  id: string;
  label: string;
  recipientType: RecipientType;
  /** Merchant code or phone number, depending on recipientType. */
  recipient: string;
  /** Editable template with {code} / {phone} / {amount}, or a menu code such as *500#. */
  template: string;
  accountName: string;
  active: boolean;
  note: string;
}

export interface Customer {
  id: string;
  name: string;
  marks: number;
}

export interface LoyaltyRule {
  enabled: boolean;
  minMarks: number;
  minBasket: number;
  type: "percent" | "fixed";
  value: number;
}

export interface ReceiptSettings {
  shopName: string;
  headerLine: string;
  footerLine: string;
  phone: string;
  address: string;
  tin: string;
  showTin: boolean;
  showTax: boolean;
  showCashier: boolean;
  logoDataUrl: string | null;
}

export interface PlanFlags {
  maxBranches: number;
  maxUsers: number;
  historyDays: number;
  receiptBranding: boolean;
  loyaltyDiscounts: boolean;
  advancedExports: boolean;
}

export interface Tenant {
  name: string;
  plan: string;
  status: string;
  flags: PlanFlags;
}

export interface CartLine {
  productId: string;
  name: string;
  unit: Unit;
  glyph: GlyphKey;
  categoryId: string;
  taxGroupId: string;
  taxName: string;
  taxRate: number;
  taxMode: TaxMode;
  unitPrice: number;
  qtyMilli: number;
}

export interface SaleLine {
  productId: string;
  name: string;
  unit: Unit;
  categoryId: string;
  qtyMilli: number;
  unitPrice: number;
  taxName: string;
  taxRate: number;
  taxMode: TaxMode;
  lineTotal: number;
}

export interface TaxBreakdownRow {
  name: string;
  rate: number;
  mode: TaxMode;
  base: number;
  tax: number;
}

export type PaymentInfo =
  | { method: "cash"; received: number; change: number }
  | {
      method: "ussd";
      channelId: string;
      channelLabel: string;
      accountName: string;
      ussd: string;
      payerName: string;
      confirmedAt: string;
    };

export interface Sale {
  id: string;
  receiptNo: string;
  branchId: string;
  branchName: string;
  cashierId: string;
  cashierName: string;
  customerName: string | null;
  lines: SaleLine[];
  subtotal: number;
  discount: number;
  taxAdded: number;
  total: number;
  taxBreakdown: TaxBreakdownRow[];
  loyaltyLabel: string | null;
  payment: PaymentInfo;
  createdAt: string;
  synced: boolean;
  marksAfter: number | null;
}

export type StockMovementKind = "opening" | "receive" | "adjust" | "sale";

export interface StockMovement {
  id: string;
  branchId: string;
  productId: string;
  /** Signed quantity in milli-units (1 pc = 1000). */
  qtyMilli: number;
  kind: StockMovementKind;
  reason: string;
  byStaffId: string;
  at: string;
  saleId?: string;
}

export type IntentStatus = "pending" | "cancelled" | "confirmed";

export interface PaymentIntent {
  id: string;
  branchId: string;
  cashierId: string;
  channelId: string;
  channelLabel: string;
  accountName: string;
  recipient: string;
  ussd: string;
  amount: number;
  lines: SaleLine[];
  subtotal: number;
  discount: number;
  taxAdded: number;
  total: number;
  taxBreakdown: TaxBreakdownRow[];
  loyaltyLabel: string | null;
  customerName: string | null;
  status: IntentStatus;
  createdAt: string;
  cancelledAt: string | null;
  cancelledBy: string | null;
  saleId: string | null;
}

export interface AuditEntry {
  id: string;
  at: string;
  byStaffId: string;
  action: string;
  detail: string;
}

export interface DeviceState {
  online: boolean;
  offlineSim: boolean;
  lastSyncAt: string | null;
  syncing: boolean;
  /** Last successful delta pull (the "Updated 12 minutes ago" timestamp). */
  lastPullAt?: string | null;
  /** Last successful outbox push confirmation. */
  lastPushAt?: string | null;
  /** Human-readable message from the last failed sync, cleared on success. */
  lastSyncError?: string | null;
  /** True once this till is driven by a signed-in backend session + pull. */
  serverMode?: boolean;
}

/**
 * Last-known stock for one branch, in the UI's milli-unit scale
 * (1 kg / 1 pc = 1000). Pulled from the server; offline sales are subtracted
 * optimistically until the next pull reconciles the authoritative figure.
 */
export interface ServerStockSnapshot {
  branchId: string;
  levels: Record<string, number>;
  at: string;
}

export interface PosState {
  tenant: Tenant;
  branches: Branch[];
  staff: Staff[];
  categories: Category[];
  taxGroups: TaxGroup[];
  products: Product[];
  channels: UssdChannel[];
  customers: Customer[];
  loyalty: LoyaltyRule;
  receiptSettings: ReceiptSettings;
  stockMovements: StockMovement[];
  sales: Sale[];
  intents: PaymentIntent[];
  cart: CartLine[];
  cartCustomer: string | null;
  activeBranchId: string;
  cashierId: string;
  auditLog: AuditEntry[];
  device: DeviceState;
  /**
   * Last authoritative branch stock returned by GET /api/sales/sync/pull.
   * Null while the till runs on the bundled demo snapshot.
   */
  serverStock?: ServerStockSnapshot | null;
  /** False until the browser has tried to restore the local snapshot. */
  hydrated: boolean;
}

export type Result = { ok: true } | { ok: false; error: string };
