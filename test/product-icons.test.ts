import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRODUCT_ICON,
  PRODUCT_ICON_OPTIONS,
  isProductIconKey,
  productIconOption,
  resolveProductGlyph,
  resolveProductIcon,
} from "@/data/product-icons";

describe("product icon fallbacks", () => {
  it("has exactly 10 hard-coded options with unique keys and glyphs", () => {
    expect(PRODUCT_ICON_OPTIONS).toHaveLength(10);
    expect(new Set(PRODUCT_ICON_OPTIONS.map((option) => option.key)).size).toBe(10);
    expect(new Set(PRODUCT_ICON_OPTIONS.map((option) => option.glyph)).size).toBe(10);
    expect(DEFAULT_PRODUCT_ICON).toBe(PRODUCT_ICON_OPTIONS[9]);
  });

  it("validates icon keys", () => {
    expect(isProductIconKey("grains")).toBe(true);
    expect(isProductIconKey("spaceship")).toBe(false);
    expect(isProductIconKey(null)).toBe(false);
    expect(productIconOption("dairy")?.glyph).toBe("milk");
    expect(productIconOption("spaceship")).toBeUndefined();
  });

  it("uses the product's chosen icon first", () => {
    expect(resolveProductGlyph("soap", "Rice 25 kg bag")).toBe("soap");
    expect(resolveProductIcon("eggs", "Cooking oil 5 L").key).toBe("eggs");
  });

  it("falls back to a matching keyword in the product name when no icon is chosen", () => {
    expect(resolveProductGlyph(null, "Rice 25 kg bag")).toBe("sack");
    expect(resolveProductGlyph(undefined, "Cassava flour 1 kg")).toBe("sack");
    expect(resolveProductGlyph(null, "Irish potatoes")).toBe("potato");
    expect(resolveProductGlyph(null, "Bananas")).toBe("banana");
    expect(resolveProductGlyph(null, "Cooking oil 5 L")).toBe("bottle");
    expect(resolveProductGlyph(null, "Fresh Milk 1 L")).toBe("milk");
    expect(resolveProductGlyph(null, "Eggs tray")).toBe("eggs");
    expect(resolveProductGlyph(null, "Bar soap")).toBe("soap");
    expect(resolveProductGlyph(null, "Toilet tissue roll")).toBe("roll");
    expect(resolveProductGlyph(null, "Candles")).toBe("candle");
    expect(resolveProductGlyph(null, "Tea leaves 500 g")).toBe("cube");
  });

  it("ignores unknown or empty icon keys and falls back to the generic pack for unknown products", () => {
    expect(resolveProductGlyph("not-a-key", "Bar soap")).toBe("soap");
    expect(resolveProductGlyph(null, "Mystery widget")).toBe(DEFAULT_PRODUCT_ICON.glyph);
    expect(resolveProductGlyph(null, "")).toBe(DEFAULT_PRODUCT_ICON.glyph);
    expect(resolveProductGlyph(null, null)).toBe(DEFAULT_PRODUCT_ICON.glyph);
    expect(resolveProductGlyph(null)).toBe(DEFAULT_PRODUCT_ICON.glyph);
  });
});
