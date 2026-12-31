import { describe, expect, it } from "vitest";
import {
  addCartLine,
  computeCartTotals,
  describeLine,
  loyaltyApplies,
  loyaltyDiscountFor,
  loyaltyLabelFor,
  loyaltyRuleSentence,
  makeCartLine,
  toSaleLines,
} from "@/lib/cart";
import type { Customer, LoyaltyRule, Product, TaxGroup } from "@/lib/types";

const vat: TaxGroup = { id: "t-vat", name: "VAT 18%", rate: 18, mode: "inclusive" };
const exempt: TaxGroup = { id: "t-ex", name: "Exempt", rate: 0, mode: "inclusive" };
const service: TaxGroup = { id: "t-svc", name: "Service 10%", rate: 10, mode: "exclusive" };

function product(overrides: Partial<Product>): Product {
  return {
    id: "p-test",
    name: "Test product",
    categoryId: "cat-test",
    unit: "pack",
    price: 1000,
    cost: 800,
    lowStock: 5,
    taxGroupId: "t-vat",
    glyph: "bag",
    active: true,
    ...overrides,
  };
}

const potato = product({ id: "p-potato", name: "Irish potatoes", unit: "kg", price: 850, taxGroupId: "t-ex", glyph: "potato" });
const tomato = product({ id: "p-tomato", name: "Tomatoes", unit: "kg", price: 1200, taxGroupId: "t-ex", glyph: "tomato" });
const beans = product({ id: "p-beans", name: "Red beans", unit: "kg", price: 1800, taxGroupId: "t-vat", glyph: "beans" });
const rice = product({ id: "p-rice", name: "Rice 1 kg", unit: "pack", price: 2200, taxGroupId: "t-ex", glyph: "bag" });

const claudine: Customer = { id: "cus-claudine", name: "Claudine Mukamana", marks: 8 };
const newPayer: Customer = { id: "cus-new", name: "New Payer", marks: 0 };

const percentRule: LoyaltyRule = { enabled: true, minMarks: 5, minBasket: 5000, type: "percent", value: 5 };
const fixedRule: LoyaltyRule = { enabled: true, minMarks: 5, minBasket: 1000, type: "fixed", value: 300 };

const noLoyalty: LoyaltyRule = { enabled: false, minMarks: 5, minBasket: 5000, type: "percent", value: 5 };

describe("cart totals", () => {
  it("rounds each line up independently and merges tax buckets", () => {
    const lines = [
      makeCartLine(potato, exempt, 500), // 425 -> 500
      makeCartLine(tomato, exempt, 1000), // 1200 -> 1200
      makeCartLine(beans, vat, 1000), // 1800 incl VAT
    ];
    const totals = computeCartTotals(lines, { loyalty: noLoyalty, customer: null });

    expect(totals.lines.map((line) => line.lineTotal)).toEqual([500, 1200, 1800]);
    expect(totals.itemCount).toBe(3);
    expect(totals.subtotal).toBe(3500);
    expect(totals.discount).toBe(0);
    expect(totals.taxAdded).toBe(0);
    expect(totals.taxIncluded).toBe(275);
    expect(totals.total).toBe(3500);
    expect(totals.loyaltyApplied).toBe(false);
    expect(totals.taxBreakdown).toEqual([
      { name: "Exempt", rate: 0, mode: "inclusive", base: 1700, tax: 0 },
      { name: "VAT 18%", rate: 18, mode: "inclusive", base: 1525, tax: 275 },
    ]);
  });

  it("adds exclusive tax on top of the line total", () => {
    const item = product({ id: "p-svc", name: "Service item", price: 1000, taxGroupId: "t-svc" });
    const totals = computeCartTotals([makeCartLine(item, service, 1000)], {
      loyalty: noLoyalty,
      customer: null,
    });
    expect(totals.subtotal).toBe(1000);
    expect(totals.taxAdded).toBe(100);
    expect(totals.total).toBe(1100);
    expect(totals.taxBreakdown).toEqual([{ name: "Service 10%", rate: 10, mode: "exclusive", base: 1000, tax: 100 }]);
  });

  it("applies the percent loyalty rule to eligible customers and taxes the discounted amount", () => {
    const totals = computeCartTotals([makeCartLine(beans, vat, 3000)], {
      loyalty: percentRule,
      customer: claudine,
    });
    expect(totals.subtotal).toBe(5400);
    expect(totals.discount).toBe(270);
    expect(totals.loyaltyApplied).toBe(true);
    expect(totals.loyaltyLabel).toBe("Loyalty 5%");
    expect(totals.taxIncluded).toBe(783); // round(5,130 × 18 / 118)
    expect(totals.total).toBe(5130);
  });

  it("spreads a basket discount across mixed-tax lines without losing a franc", () => {
    const totals = computeCartTotals(
      [makeCartLine(rice, exempt, 1000), makeCartLine(beans, vat, 1000)],
      { loyalty: percentRule, customer: claudine },
    );
    // subtotal 4000 is below the 5,000 basket minimum
    expect(totals.loyaltyApplied).toBe(false);
    expect(totals.discount).toBe(0);
    expect(totals.total).toBe(4000);

    const big = computeCartTotals(
      [makeCartLine(rice, exempt, 1000), makeCartLine(beans, vat, 2000)], // 2200 + 3600 = 5800
      { loyalty: percentRule, customer: claudine },
    );
    expect(big.subtotal).toBe(5800);
    expect(big.discount).toBe(290);
    expect(big.total).toBe(5510);
    // Discount allocation: 2200*290/5800 = 110; 3600*290/5800 = 180 -> net VAT line 3420
    // VAT in 3420: round(3420*18/118) = 522
    expect(big.taxIncluded).toBe(522);
    const vatRow = big.taxBreakdown.find((row) => row.name === "VAT 18%");
    expect(vatRow).toEqual({ name: "VAT 18%", rate: 18, mode: "inclusive", base: 2898, tax: 522 });
  });

  it("applies a fixed discount and clamps it to the basket", () => {
    const totals = computeCartTotals([makeCartLine(beans, vat, 1000)], {
      loyalty: fixedRule,
      customer: claudine,
    });
    expect(totals.discount).toBe(300);
    expect(totals.total).toBe(1500);
    expect(totals.taxIncluded).toBe(229); // round(1500*18/118)
    expect(totals.loyaltyLabel).toBe("Loyalty 300 RWF");

    expect(loyaltyDiscountFor(fixedRule, 200)).toBe(200);
    expect(loyaltyDiscountFor(fixedRule, 0)).toBe(0);
  });

  it("does not discount below the mark threshold, below the basket minimum, when off, or without a customer", () => {
    const line = makeCartLine(rice, exempt, 3000); // 6600
    expect(loyaltyApplies(percentRule, newPayer, 6600)).toBe(false);
    expect(loyaltyApplies(percentRule, claudine, 6600)).toBe(true);
    expect(loyaltyApplies(percentRule, claudine, 4999)).toBe(false);
    expect(loyaltyApplies(percentRule, null, 6600)).toBe(false);
    expect(loyaltyApplies(noLoyalty, claudine, 6600)).toBe(false);
    expect(computeCartTotals([line], { loyalty: noLoyalty, customer: claudine }).discount).toBe(0);
  });
});

describe("loyalty helpers", () => {
  it("labels the rule for receipts and the owner desk", () => {
    expect(loyaltyLabelFor(percentRule)).toBe("Loyalty 5%");
    expect(loyaltyLabelFor(fixedRule)).toBe("Loyalty 300 RWF");
    expect(loyaltyRuleSentence(percentRule)).toBe("Customers with 5+ marks get 5% off baskets from 5,000 RWF.");
    expect(loyaltyRuleSentence({ ...fixedRule, value: 500 })).toBe(
      "Customers with 5+ marks get 500 RWF off baskets from 1,000 RWF.",
    );
    expect(loyaltyRuleSentence(noLoyalty)).toBe("Loyalty discount rule is off. Marks still add up.");
  });
});

describe("cart line helpers", () => {
  it("merges repeated products and keeps the first snapshot price", () => {
    const first = makeCartLine(beans, vat, 1000);
    const second = { ...makeCartLine(beans, vat, 1000), qtyMilli: 2000, unitPrice: 9999 };
    const cart = addCartLine(addCartLine([], first), second);
    expect(cart).toHaveLength(1);
    expect(cart[0].qtyMilli).toBe(3000);
    expect(cart[0].unitPrice).toBe(1800);
  });

  it("snapshots totals into immutable sale lines and describes them", () => {
    const totals = computeCartTotals([makeCartLine(potato, exempt, 500), makeCartLine(beans, vat, 1000)], {
      loyalty: percentRule,
      customer: claudine,
    });
    const saleLines = toSaleLines(totals);
    expect(saleLines[0]).toEqual({
      productId: "p-potato",
      name: "Irish potatoes",
      unit: "kg",
      categoryId: "cat-test",
      qtyMilli: 500,
      unitPrice: 850,
      taxName: "Exempt",
      taxRate: 0,
      taxMode: "inclusive",
      lineTotal: 500,
    });
    expect(describeLine(saleLines[0])).toBe("0.5 kg × 850");
  });
});
