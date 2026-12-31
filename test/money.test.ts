import { describe, expect, it } from "vitest";
import {
  QTY_SCALE,
  formatQty,
  formatRwf,
  isFractionalUnit,
  lineTotal,
  parseQty,
  roundUpTo100,
  taxForAmount,
  unitStepMilli,
} from "@/lib/money";

describe("line rounding: each sale line rounds UP to the next 100 RWF", () => {
  it("rounds 1,230 up to 1,300 and keeps 1,300 at 1,300", () => {
    expect(roundUpTo100(1230)).toBe(1300);
    expect(roundUpTo100(1300)).toBe(1300);
    expect(roundUpTo100(1201)).toBe(1300);
    expect(roundUpTo100(101)).toBe(200);
    expect(roundUpTo100(0)).toBe(0);
  });

  it("prices fractional kilos up, then rounds the line up", () => {
    // 850 RWF/kg × 0.5 kg = 425 -> 500
    expect(lineTotal(850, 500)).toBe(500);
    // 1300 RWF/kg × 1 kg = 1300 -> 1300 exactly (no extra round)
    expect(lineTotal(1300, 1000)).toBe(1300);
    // 1230 RWF/kg × 1 kg = 1230 -> 1300
    expect(lineTotal(1230, 1000)).toBe(1300);
    // 650 RWF/kg × 1.5 kg = 975 -> 1000
    expect(lineTotal(650, 1500)).toBe(1000);
    // 850 RWF/kg × 1 kg = 850 -> 900
    expect(lineTotal(850, 1000)).toBe(900);
    // 38500 RWF bag × 1 = 38500 already a multiple of 100
    expect(lineTotal(38500, 1000)).toBe(38500);
  });

  it("rejects empty or invalid amounts safely", () => {
    expect(lineTotal(850, 0)).toBe(0);
    expect(lineTotal(0, 1000)).toBe(0);
    expect(lineTotal(850.5, 1000)).toBe(0);
    expect(lineTotal(-100, 1000)).toBe(0);
  });
});

describe("quantity parsing and formatting", () => {
  it("parses fractional and whole quantities into integer milli-units", () => {
    expect(QTY_SCALE).toBe(1000);
    expect(parseQty("0.5")).toBe(500);
    expect(parseQty("1.25")).toBe(1250);
    expect(parseQty("2")).toBe(2000);
    expect(parseQty("0,5")).toBe(500);
    expect(parseQty(" 1.50 ")).toBe(1500);
    expect(parseQty("0.001")).toBe(1);
  });

  it("rejects empty, zero, negative or over-precise input", () => {
    expect(parseQty("")).toBeNull();
    expect(parseQty("0")).toBeNull();
    expect(parseQty("0.000")).toBeNull();
    expect(parseQty("-1")).toBeNull();
    expect(parseQty("1.2345")).toBeNull();
    expect(parseQty("abc")).toBeNull();
    expect(parseQty("1.")).toBeNull();
  });

  it("formats quantities without trailing zeros", () => {
    expect(formatQty(500)).toBe("0.5");
    expect(formatQty(1500)).toBe("1.5");
    expect(formatQty(2000)).toBe("2");
    expect(formatQty(1250)).toBe("1.25");
    expect(formatQty(1005)).toBe("1.005");
    expect(formatQty(0)).toBe("0");
    expect(formatQty(-1500)).toBe("-1.5");
  });

  it("knows which units sell by fraction", () => {
    expect(isFractionalUnit("kg")).toBe(true);
    expect(isFractionalUnit("L")).toBe(true);
    expect(isFractionalUnit("pc")).toBe(false);
    expect(isFractionalUnit("bag")).toBe(false);
    expect(unitStepMilli("kg")).toBe(500);
    expect(unitStepMilli("pc")).toBe(1000);
  });
});

describe("RWF formatting", () => {
  it("groups thousands with commas", () => {
    expect(formatRwf(0)).toBe("0");
    expect(formatRwf(850)).toBe("850");
    expect(formatRwf(12300)).toBe("12,300");
    expect(formatRwf(1234567)).toBe("1,234,567");
    expect(formatRwf(-500)).toBe("-500");
  });
});

describe("tax maths", () => {
  it("extracts inclusive VAT from a rounded line", () => {
    expect(taxForAmount(1000, 18, "inclusive")).toEqual({ base: 847, tax: 153 });
    expect(taxForAmount(1710, 18, "inclusive")).toEqual({ base: 1449, tax: 261 });
  });

  it("adds exclusive tax on top of the line", () => {
    expect(taxForAmount(1000, 18, "exclusive")).toEqual({ base: 1000, tax: 180 });
  });

  it("reports no tax for exempt lines", () => {
    expect(taxForAmount(1000, 0, "inclusive")).toEqual({ base: 1000, tax: 0 });
    expect(taxForAmount(1000, 0, "exclusive")).toEqual({ base: 1000, tax: 0 });
  });
});
