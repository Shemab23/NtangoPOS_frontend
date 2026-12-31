import type { TaxBreakdownRow, TaxMode } from "./types";

/** Quantity scale: quantities are stored as integer milli-units (1 unit = 1000). */
export const QTY_SCALE = 1000;

/** Units sold by fraction (weight/volume). Everything else steps by whole pieces. */
export function isFractionalUnit(unit: string): boolean {
  return unit === "kg" || unit === "L";
}

/** Default stepper size in milli-units. */
export function unitStepMilli(unit: string): number {
  return isFractionalUnit(unit) ? 500 : 1000;
}

/**
 * Parse a typed quantity ("0.5", "1.25", "2") into integer milli-units.
 * Returns null for empty, zero, negative or over-precise input.
 */
export function parseQty(input: string): number | null {
  const text = input.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  const milli = Number(whole) * QTY_SCALE + Number(frac.padEnd(3, "0"));
  if (!Number.isFinite(milli) || milli <= 0) return null;
  return milli;
}

/** Format integer milli-units as a short quantity: 1500 -> "1.5", 2000 -> "2". */
export function formatQty(qtyMilli: number): string {
  const sign = qtyMilli < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(qtyMilli));
  const whole = Math.floor(abs / QTY_SCALE);
  const frac = String(abs % QTY_SCALE)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return frac ? `${sign}${whole}.${frac}` : `${sign}${whole}`;
}

/** Format an integer RWF amount with thousands separators, e.g. 12,300. */
export function formatRwf(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = rounded < 0 ? "-" : "";
  return sign + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Round a whole-RWF amount UP to the next 100 RWF (1230 -> 1300, 1300 -> 1300). */
export function roundUpTo100(amountRwf: number): number {
  return Math.ceil(amountRwf / 100) * 100;
}

/**
 * The single line-rounding rule: each sale line total is rounded UP to the
 * next 100 RWF. Money stays integer-only; quantity is integer milli-units.
 *   lineTotal(unitPrice, qtyMilli) = ceil(unitPrice * qtyMilli / 1000 / 100) * 100
 */
export function lineTotal(unitPrice: number, qtyMilli: number): number {
  if (!Number.isInteger(unitPrice) || unitPrice < 0 || qtyMilli <= 0) return 0;
  const rawMilliRwf = unitPrice * qtyMilli; // RWF * milli-units = milli-RWF * 1000
  return Math.floor((rawMilliRwf + 99_999) / 100_000) * 100;
}

export interface TaxAmount {
  base: number;
  tax: number;
}

/** Tax contained in (inclusive) or added to (exclusive) a whole-RWF line amount. */
export function taxForAmount(amount: number, rate: number, mode: TaxMode): TaxAmount {
  if (rate <= 0) return { base: amount, tax: 0 };
  if (mode === "inclusive") {
    const tax = Math.round((amount * rate) / (100 + rate));
    return { base: amount - tax, tax };
  }
  const tax = Math.round((amount * rate) / 100);
  return { base: amount, tax };
}

export function taxKey(row: Pick<TaxBreakdownRow, "name" | "rate" | "mode">): string {
  return `${row.name}|${row.rate}|${row.mode}`;
}
