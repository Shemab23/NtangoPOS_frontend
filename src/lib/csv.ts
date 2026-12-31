import { formatQty } from "./money";
import { formatDate, formatTime, kigaliDay } from "./time";
import type { Category, Sale } from "./types";

export interface SalesExportFilters {
  from: string;
  to: string;
  branchId: string;
  cashierId: string;
  method: "all" | "cash" | "ussd";
  categoryId: string;
  customer: string;
  receiptNo: string;
}

export const ALL_FILTERS: SalesExportFilters = {
  from: "",
  to: "",
  branchId: "",
  cashierId: "",
  method: "all",
  categoryId: "",
  customer: "",
  receiptNo: "",
};

export function matchesSaleFilters(sale: Sale, filters: SalesExportFilters): boolean {
  const day = kigaliDay(sale.createdAt);
  if (filters.from && day < filters.from) return false;
  if (filters.to && day > filters.to) return false;
  if (filters.branchId && sale.branchId !== filters.branchId) return false;
  if (filters.cashierId && sale.cashierId !== filters.cashierId) return false;
  if (filters.method !== "all" && sale.payment.method !== filters.method) return false;
  if (filters.customer && !(sale.customerName ?? "").toLowerCase().includes(filters.customer.trim().toLowerCase())) {
    return false;
  }
  if (filters.receiptNo && !sale.receiptNo.toLowerCase().includes(filters.receiptNo.trim().toLowerCase())) {
    return false;
  }
  return true;
}

export function filterSales(sales: Sale[], filters: SalesExportFilters): Sale[] {
  return sales.filter((sale) => matchesSaleFilters(sale, filters));
}

export function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

const HEADER = [
  "receipt_no",
  "date",
  "time",
  "branch",
  "cashier",
  "customer",
  "payment_method",
  "channel",
  "payer_name",
  "product",
  "category",
  "unit",
  "quantity",
  "unit_price_rwf",
  "line_total_rwf",
  "tax_name",
  "tax_rate_pct",
  "tax_mode",
  "sale_discount_rwf",
  "sale_total_rwf",
  "synced",
];

/**
 * Build a CSV of sale lines from joined data, limited to the requested scope.
 * One row per sale line; category filtering keeps only matching lines.
 */
export function buildSalesCsv(sales: Sale[], categories: Category[], filters: SalesExportFilters): string {
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const rows: string[] = [HEADER.join(",")];

  for (const sale of filterSales(sales, filters)) {
    const lines = filters.categoryId
      ? sale.lines.filter((line) => line.categoryId === filters.categoryId)
      : sale.lines;
    for (const line of lines) {
      const payment = sale.payment;
      rows.push(
        [
          sale.receiptNo,
          formatDate(sale.createdAt),
          formatTime(sale.createdAt),
          sale.branchName,
          sale.cashierName,
          sale.customerName ?? "",
          payment.method === "cash" ? "cash" : "ussd",
          payment.method === "ussd" ? payment.channelLabel : "",
          payment.method === "ussd" ? payment.payerName : "",
          line.name,
          categoryName.get(line.categoryId) ?? "",
          line.unit,
          formatQty(line.qtyMilli),
          line.unitPrice,
          line.lineTotal,
          line.taxName,
          line.taxRate,
          line.taxMode,
          sale.discount,
          sale.total,
          sale.synced ? "yes" : "no",
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return rows.join("\r\n") + "\r\n";
}

/** Minimal JSON backup of sales that have not synced yet. */
export function buildUnsyncedBackup(sales: Sale[]): string {
  const unsynced = sales.filter((sale) => !sale.synced);
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), unsyncedCount: unsynced.length, sales: unsynced },
    null,
    2,
  );
}
