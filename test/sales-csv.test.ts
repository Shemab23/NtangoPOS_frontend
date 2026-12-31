import { describe, expect, it } from "vitest";
import { createSeedState } from "@/data/seed";
import { ALL_FILTERS, buildSalesCsv, buildUnsyncedBackup, csvCell, filterSales, type SalesExportFilters } from "@/lib/csv";
import { applyCustomerMark, cleanCustomerName, customerForPricing, findCustomer, marksForName, nextReceiptNo, suggestCustomerNames } from "@/lib/sales";
import { isLowStock, stockLevelsForBranch } from "@/lib/stock";
import { kigaliToday, shiftDay } from "@/lib/time";

describe("customer names and loyalty marks", () => {
  const customers = [
    { id: "c1", name: "Claudine Mukamana", marks: 8 },
    { id: "c2", name: "Josiane Umutoni", marks: 6 },
    { id: "c3", name: "Emmanuel Nkurunziza", marks: 4 },
  ];

  it("cleans extra whitespace from names", () => {
    expect(cleanCustomerName("  Claudine   Mukamana ")).toBe("Claudine Mukamana");
  });

  it("reuses a known customer case-insensitively and adds exactly one mark", () => {
    const result = applyCustomerMark(customers, "  claudine   mukamana ", "new-id");
    expect(result.created).toBe(false);
    expect(result.customerName).toBe("Claudine Mukamana");
    expect(result.marksAfter).toBe(9);
    expect(result.customers.find((c) => c.id === "c1")?.marks).toBe(9);
    expect(result.customers).toHaveLength(3);
    // original list is not mutated
    expect(customers[0].marks).toBe(8);
  });

  it("creates a new customer with one mark for an unknown payer", () => {
    const result = applyCustomerMark(customers, "  Kids   Corner ", "cus-new");
    expect(result.created).toBe(true);
    expect(result.customerName).toBe("Kids Corner");
    expect(result.marksAfter).toBe(1);
    expect(result.customers.at(-1)).toEqual({ id: "cus-new", name: "Kids Corner", marks: 1 });
  });

  it("looks up marks, customers and pricing placeholders", () => {
    expect(marksForName(customers, "claudine mukamana")).toBe(8);
    expect(marksForName(customers, "Nobody")).toBe(0);
    expect(marksForName(customers, null)).toBe(0);
    expect(findCustomer(customers, "JOSIANE UMUTONI")?.id).toBe("c2");
    expect(findCustomer(customers, "  ")).toBeNull();
    expect(customerForPricing(customers, "New Payer")).toEqual({ id: "new", name: "New Payer", marks: 0 });
    expect(customerForPricing(customers, null)).toBeNull();
  });

  it("suggests prefix matches first, then the rest", () => {
    const mixed = [
      { id: "muk", name: "Mukamana", marks: 8 },
      { id: "ami", name: "Amina", marks: 2 },
      { id: "ama", name: "Amani", marks: 3 },
    ];
    expect(suggestCustomerNames(mixed, "am", 5).map((c) => c.id)).toEqual(["ami", "ama", "muk"]);
    expect(suggestCustomerNames(mixed, "zzz", 5)).toEqual([]);
    expect(suggestCustomerNames(customers, "", 2).map((c) => c.name)).toEqual([
      "Claudine Mukamana",
      "Josiane Umutoni",
    ]);
  });
});

describe("receipt numbers", () => {
  it("increments per branch prefix using the highest existing number", () => {
    const seed = createSeedState();
    expect(nextReceiptNo(seed.sales, { code: "KIM" })).toBe("KIM-0004");
    expect(nextReceiptNo(seed.sales, { code: "NYA" })).toBe("NYA-0003");
    expect(nextReceiptNo(seed.sales, { code: "REM" })).toBe("REM-0002");
    expect(nextReceiptNo([], { code: "GIK" })).toBe("GIK-0001");
    expect(
      nextReceiptNo(
        [
          { ...seed.sales[0], receiptNo: "KIM-0009" },
          { ...seed.sales[0], receiptNo: "KIM-0002" },
          { ...seed.sales[0], receiptNo: "KIMX-0099" },
        ],
        { code: "KIM" },
      ),
    ).toBe("KIM-0010");
  });
});

describe("stock levels", () => {
  const seed = createSeedState();

  it("derives each branch from movement rows only", () => {
    const kim = stockLevelsForBranch(seed.stockMovements, "br-kim");
    const nya = stockLevelsForBranch(seed.stockMovements, "br-nya");
    // Kimironko opening count: 22 kg potatoes, 2 bottles of 5 L oil, 8 bags of 25 kg rice
    expect(kim["p-potato"]).toBe(22000);
    // Nyamirambo has its own 30 kg opening and never sees Kimironko's counts
    expect(nya["p-potato"]).toBe(30000);
    expect(kim["p-oil5"]).toBe(2000);
    expect(kim["p-rice25"]).toBe(8000);
    // Selling from one branch never touches another branch's level
    expect(nya["p-rice25"]).toBe(5000);
  });

  it("flags low stock at or below the product level", () => {
    expect(isLowStock(20000, { lowStock: 20 })).toBe(true);
    expect(isLowStock(20001, { lowStock: 20 })).toBe(false);
    expect(isLowStock(0, { lowStock: 0 })).toBe(true);
    expect(isLowStock(1000, { lowStock: 3 })).toBe(true);
  });
});

describe("sales CSV export", () => {
  const seed = createSeedState();
  const today = kigaliToday();
  const yesterday = shiftDay(today, -1);

  const todayFilters: SalesExportFilters = { ...ALL_FILTERS, from: today, to: today };

  function rows(csv: string): string[] {
    return csv.split("\r\n").filter((line) => line.length > 0);
  }

  it("escapes cells that contain commas, quotes or newlines", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(null)).toBe("");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvCell("line 1\nline 2")).toBe('"line 1\nline 2"');
  });

  it("writes one row per sale line with a 21-column header", () => {
    const csv = buildSalesCsv(seed.sales, seed.categories, todayFilters);
    const lines = rows(csv);
    const header = lines[0].split(",");
    expect(header).toHaveLength(21);
    expect(header[0]).toBe("receipt_no");
    expect(header.at(-1)).toBe("synced");
    // 4 sales today (3 + 3 + 3 + 2 lines) = 11 rows
    expect(lines).toHaveLength(12);
    expect(csv).toContain("KIM-0003");
    expect(csv).toContain("MTN MoMoPay");
    expect(csv).toContain("Claudine Mukamana");
    expect(csv).toContain(",535,10165,yes");
    expect(csv).toContain("REM-0001");
    expect(csv).not.toContain("NYA-0001"); // yesterday's sale
  });

  it("filters by date range, branch and payment method", () => {
    expect(rows(buildSalesCsv(seed.sales, seed.categories, { ...ALL_FILTERS, from: yesterday, to: yesterday }))).toHaveLength(7);
    expect(rows(buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, method: "ussd" }))).toHaveLength(6);
    expect(
      rows(buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, branchId: "br-rem", method: "ussd" })),
    ).toHaveLength(3);
    expect(rows(buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, branchId: "br-nya" }))).toHaveLength(4);
    expect(filterSales(seed.sales, { ...ALL_FILTERS, from: today, to: today, branchId: "br-kim" })).toHaveLength(2);
  });

  it("filters by category (line level), customer and receipt number", () => {
    const staples = rows(
      buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, categoryId: "cat-staples" }),
    );
    // header + rice1 (KIM-0002) + maize & beans (NYA-0002) + potato & rice1 (KIM-0003)
    expect(staples).toHaveLength(6);
    expect(staples.slice(1).every((row) => row.includes(",Staples,"))).toBe(true);

    const claudine = rows(
      buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, customer: "claudine" }),
    );
    expect(claudine).toHaveLength(4);
    expect(claudine.slice(1).every((row) => row.includes("Claudine Mukamana"))).toBe(true);

    const receipt = rows(
      buildSalesCsv(seed.sales, seed.categories, { ...todayFilters, receiptNo: "kim-0003" }),
    );
    expect(receipt).toHaveLength(4);
    expect(receipt.slice(1).every((row) => row.startsWith("KIM-0003,"))).toBe(true);

    expect(rows(buildSalesCsv(seed.sales, seed.categories, { ...ALL_FILTERS, cashierId: "u-eric" }))).toHaveLength(7);
  });

  it("marks offline sales as not synced and backs them up as JSON", () => {
    const unsynced = seed.sales.map((sale, index) => (index === 0 ? { ...sale, synced: false } : sale));
    const csv = buildSalesCsv(unsynced, seed.categories, { ...ALL_FILTERS, receiptNo: "NYA-0001" });
    expect(csv).toContain(",no\r\n");

    const backup = JSON.parse(buildUnsyncedBackup(unsynced)) as {
      unsyncedCount: number;
      sales: Array<{ id: string }>;
    };
    expect(backup.unsyncedCount).toBe(1);
    expect(backup.sales).toHaveLength(1);
    expect(backup.sales[0].id).toBe("sale-seed-0001");
    expect(JSON.parse(buildUnsyncedBackup(seed.sales)).unsyncedCount).toBe(0);
  });
});
