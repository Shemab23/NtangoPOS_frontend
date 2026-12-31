import { formatQty, formatRwf, lineTotal, taxForAmount, taxKey } from "./money";
import type {
  CartLine,
  Customer,
  LoyaltyRule,
  Product,
  SaleLine,
  TaxBreakdownRow,
  TaxGroup,
} from "./types";

export interface CartTotals {
  lines: Array<CartLine & { lineTotal: number }>;
  itemCount: number;
  subtotal: number;
  discount: number;
  taxAdded: number;
  taxIncluded: number;
  total: number;
  taxBreakdown: TaxBreakdownRow[];
  loyaltyApplied: boolean;
  loyaltyLabel: string | null;
}

export interface LoyaltyContext {
  loyalty: LoyaltyRule;
  customer: Customer | null;
}

export function loyaltyLabelFor(rule: LoyaltyRule): string {
  return rule.type === "percent" ? `Loyalty ${rule.value}%` : `Loyalty ${formatRwf(rule.value)} RWF`;
}

/** Plain-language sentence for the owner's single loyalty rule. */
export function loyaltyRuleSentence(rule: LoyaltyRule): string {
  if (!rule.enabled) return "Loyalty discount rule is off. Marks still add up.";
  const off = rule.type === "percent" ? `${rule.value}%` : `${formatRwf(rule.value)} RWF`;
  return `Customers with ${rule.minMarks}+ marks get ${off} off baskets from ${formatRwf(rule.minBasket)} RWF.`;
}

/** Does the one optional owner rule apply to this customer + subtotal? */
export function loyaltyApplies(rule: LoyaltyRule, customer: Customer | null, subtotal: number): boolean {
  if (!rule.enabled || !customer) return false;
  if (rule.value <= 0) return false;
  if (customer.marks < rule.minMarks) return false;
  if (subtotal < rule.minBasket) return false;
  return true;
}

export function loyaltyDiscountFor(rule: LoyaltyRule, subtotal: number): number {
  if (subtotal <= 0) return 0;
  const raw = rule.type === "percent" ? Math.round((subtotal * rule.value) / 100) : Math.round(rule.value);
  return Math.max(0, Math.min(subtotal, raw));
}

/**
 * Price a basket: each line rounds UP to the next 100 RWF, then the optional
 * loyalty discount applies to the basket. Exclusive tax is added on the
 * discounted amount; inclusive tax is reported as already inside the total.
 */
export function computeCartTotals(lines: CartLine[], context: LoyaltyContext): CartTotals {
  const { loyalty, customer } = context;
  const priced = lines.map((line) => ({ ...line, lineTotal: lineTotal(line.unitPrice, line.qtyMilli) }));
  const subtotal = priced.reduce((sum, line) => sum + line.lineTotal, 0);

  const loyaltyApplied = loyaltyApplies(loyalty, customer, subtotal);
  const discount = loyaltyApplied ? loyaltyDiscountFor(loyalty, subtotal) : 0;

  // Spread the basket discount across lines (largest-remainder-free, whole RWF)
  // so tax is computed on the discounted amount.
  let allocated = 0;
  const buckets = new Map<string, TaxBreakdownRow>();
  let taxAdded = 0;
  let taxIncluded = 0;

  priced.forEach((line, index) => {
    let lineDiscount = 0;
    if (discount > 0 && subtotal > 0) {
      if (index === priced.length - 1) {
        lineDiscount = Math.min(line.lineTotal, Math.max(0, discount - allocated));
      } else {
        lineDiscount = Math.min(line.lineTotal, Math.round((line.lineTotal * discount) / subtotal));
        allocated += lineDiscount;
      }
    }
    const net = Math.max(0, line.lineTotal - lineDiscount);
    const { base, tax } = taxForAmount(net, line.taxRate, line.taxMode);
    if (line.taxMode === "inclusive") taxIncluded += tax;
    else taxAdded += tax;

    const key = taxKey({ name: line.taxName, rate: line.taxRate, mode: line.taxMode });
    const bucket = buckets.get(key) ?? {
      name: line.taxName,
      rate: line.taxRate,
      mode: line.taxMode,
      base: 0,
      tax: 0,
    };
    bucket.base += base;
    bucket.tax += tax;
    buckets.set(key, bucket);
  });

  const total = subtotal - discount + taxAdded;

  return {
    lines: priced,
    itemCount: priced.length,
    subtotal,
    discount,
    taxAdded,
    taxIncluded,
    total,
    taxBreakdown: Array.from(buckets.values()),
    loyaltyApplied,
    loyaltyLabel: loyaltyApplied ? loyaltyLabelFor(loyalty) : null,
  };
}

/** Snapshot cart lines into immutable sale lines. */
export function toSaleLines(totals: CartTotals): SaleLine[] {
  return totals.lines.map((line) => ({
    productId: line.productId,
    name: line.name,
    unit: line.unit,
    categoryId: line.categoryId,
    qtyMilli: line.qtyMilli,
    unitPrice: line.unitPrice,
    taxName: line.taxName,
    taxRate: line.taxRate,
    taxMode: line.taxMode,
    lineTotal: line.lineTotal,
  }));
}

/** Build a cart line snapshot from a product + its tax group. */
export function makeCartLine(product: Product, tax: TaxGroup, qtyMilli: number): CartLine {
  return {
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
}

/** Add or increase a cart line; keeps the existing snapshot price when already present. */
export function addCartLine(cart: CartLine[], line: CartLine): CartLine[] {
  const existing = cart.find((item) => item.productId === line.productId);
  if (existing) {
    return cart.map((item) =>
      item.productId === line.productId ? { ...item, qtyMilli: item.qtyMilli + line.qtyMilli } : item,
    );
  }
  return [...cart, line];
}

/** Compact customer-facing summary used on receipts and trays, e.g. "0.5 kg × 850". */
export function describeLine(line: Pick<SaleLine, "qtyMilli" | "unit" | "unitPrice">): string {
  return `${formatQty(line.qtyMilli)} ${line.unit} × ${formatRwf(line.unitPrice)}`;
}
