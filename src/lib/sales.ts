import type { CartTotals } from "./cart";
import { toSaleLines } from "./cart";
import type {
  Branch,
  Customer,
  PaymentInfo,
  Sale,
  SaleLine,
  Staff,
  TaxBreakdownRow,
} from "./types";

export interface BuildSaleInput {
  id: string;
  receiptNo: string;
  branch: Pick<Branch, "id" | "name">;
  cashier: Pick<Staff, "id" | "name">;
  customerName: string | null;
  totals: CartTotals;
  payment: PaymentInfo;
  createdAt: string;
  synced: boolean;
  marksAfter: number | null;
}

/** Freeze a priced basket into an immutable sale record. */
export function buildSale(input: BuildSaleInput): Sale {
  const { totals, payment } = input;
  return {
    id: input.id,
    receiptNo: input.receiptNo,
    branchId: input.branch.id,
    branchName: input.branch.name,
    cashierId: input.cashier.id,
    cashierName: input.cashier.name,
    customerName: input.customerName,
    lines: toSaleLines(totals),
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxAdded: totals.taxAdded,
    total: totals.total,
    taxBreakdown: totals.taxBreakdown,
    loyaltyLabel: totals.loyaltyLabel,
    payment,
    createdAt: input.createdAt,
    synced: input.synced,
    marksAfter: input.marksAfter,
  };
}

/** Next receipt number for a branch: KIM-0004, NYA-0003, ... */
export function nextReceiptNo(sales: Sale[], branch: Pick<Branch, "code">): string {
  const prefix = `${branch.code}-`;
  let max = 0;
  for (const sale of sales) {
    if (!sale.receiptNo.startsWith(prefix)) continue;
    const n = Number.parseInt(sale.receiptNo.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export function cleanCustomerName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export interface MarkResult {
  customers: Customer[];
  customerName: string;
  marksAfter: number;
  created: boolean;
}

/**
 * Add exactly +1 loyalty mark to the payer. Known names (case-insensitive)
 * are reused; an unknown name creates a new customer. Callers must only call
 * this once per confirmed sale.
 */
export function applyCustomerMark(customers: Customer[], rawName: string, newCustomerId: string): MarkResult {
  const name = cleanCustomerName(rawName);
  const existing = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    const marksAfter = existing.marks + 1;
    return {
      customers: customers.map((c) => (c.id === existing.id ? { ...c, marks: marksAfter } : c)),
      customerName: existing.name,
      marksAfter,
      created: false,
    };
  }
  const marksAfter = 1;
  return {
    customers: [...customers, { id: newCustomerId, name, marks: marksAfter }],
    customerName: name,
    marksAfter,
    created: true,
  };
}

/** Loyalty marks for a known customer name, or 0 for a new name. */
export function marksForName(customers: Customer[], name: string | null): number {
  if (!name) return 0;
  const clean = cleanCustomerName(name).toLowerCase();
  return customers.find((c) => c.name.toLowerCase() === clean)?.marks ?? 0;
}

export function findCustomer(customers: Customer[], name: string | null): Customer | null {
  if (!name) return null;
  const clean = cleanCustomerName(name).toLowerCase();
  if (!clean) return null;
  return customers.find((c) => c.name.toLowerCase() === clean) ?? null;
}

/** Customer object used to price the basket: existing record, or a zero-mark placeholder. */
export function customerForPricing(customers: Customer[], name: string | null): Customer | null {
  if (!name) return null;
  const clean = cleanCustomerName(name);
  if (!clean) return null;
  return findCustomer(customers, clean) ?? { id: "new", name: clean, marks: 0 };
}

/** Known customer names matching what has been typed so far (name autocomplete). */
export function suggestCustomerNames(customers: Customer[], query: string, limit = 5): Customer[] {
  const q = cleanCustomerName(query).toLowerCase();
  const matches = q
    ? customers.filter((c) => c.name.toLowerCase().includes(q))
    : [...customers].sort((a, b) => b.marks - a.marks);
  const starts = matches.filter((c) => c.name.toLowerCase().startsWith(q));
  const rest = matches.filter((c) => !c.name.toLowerCase().startsWith(q));
  return [...starts, ...rest].slice(0, limit);
}

export interface SaleSnapshotTotals {
  lines: SaleLine[];
  subtotal: number;
  discount: number;
  taxAdded: number;
  total: number;
  taxBreakdown: TaxBreakdownRow[];
  loyaltyLabel: string | null;
}

/** Build a sale from already-frozen totals (used when confirming a pending QR intent). */
export function buildSaleFromSnapshot(
  input: Omit<BuildSaleInput, "totals"> & { snapshot: SaleSnapshotTotals },
): Sale {
  const { snapshot, payment } = input;
  return {
    id: input.id,
    receiptNo: input.receiptNo,
    branchId: input.branch.id,
    branchName: input.branch.name,
    cashierId: input.cashier.id,
    cashierName: input.cashier.name,
    customerName: input.customerName,
    lines: snapshot.lines.map((line) => ({ ...line })),
    subtotal: snapshot.subtotal,
    discount: snapshot.discount,
    taxAdded: snapshot.taxAdded,
    total: snapshot.total,
    taxBreakdown: snapshot.taxBreakdown.map((row) => ({ ...row })),
    loyaltyLabel: snapshot.loyaltyLabel,
    payment,
    createdAt: input.createdAt,
    synced: input.synced,
    marksAfter: input.marksAfter,
  };
}
