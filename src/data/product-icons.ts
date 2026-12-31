// Ten hard-coded product icon options. Every product can pick one of these in
// the catalogue; if a product has no uploaded picture (or no choice yet), the
// till tile and the catalogue list fall back to the matching option by keyword.
// The glyphs themselves are hand-drawn strokes in src/components/icons.tsx.

import type { GlyphKey } from "@/lib/types";

export interface ProductIconOption {
  key: string;
  label: string;
  glyph: GlyphKey;
  /** lowercase keywords matched against the product name for the fallback */
  keywords: readonly string[];
}

export const PRODUCT_ICON_OPTIONS = [
  {
    key: "grains",
    label: "Grains & flour",
    glyph: "sack",
    keywords: ["rice", "flour", "maize", "cassava", "sack", "beans", "salt", "sugar", "grain"],
  },
  {
    key: "produce",
    label: "Vegetables",
    glyph: "potato",
    keywords: ["potato", "onion", "tomato", "carrot", "cabbage", "pepper", "vegetable", "greens"],
  },
  {
    key: "fruit",
    label: "Fruit",
    glyph: "banana",
    keywords: ["banana", "fruit", "apple", "mango", "avocado", "orange", "pineapple", "passion"],
  },
  {
    key: "bottle",
    label: "Bottles & oil",
    glyph: "bottle",
    keywords: ["oil", "water", "juice", "soda", "drink", "wine", "bottle"],
  },
  {
    key: "dairy",
    label: "Milk & dairy",
    glyph: "milk",
    keywords: ["milk", "dairy", "yogurt", "cheese", "butter", "cream"],
  },
  {
    key: "eggs",
    label: "Eggs",
    glyph: "eggs",
    keywords: ["egg"],
  },
  {
    key: "soap",
    label: "Soap & cleaning",
    glyph: "soap",
    keywords: ["soap", "detergent", "cleaning", "wash", "bleach", "powder", "sanitizer"],
  },
  {
    key: "paper",
    label: "Tissue & paper",
    glyph: "roll",
    keywords: ["tissue", "toilet", "paper", "roll", "napkin"],
  },
  {
    key: "candle",
    label: "Candles & light",
    glyph: "candle",
    keywords: ["candle", "match", "lighter", "torch", "lamp", "battery"],
  },
  {
    key: "pack",
    label: "Packaged goods",
    glyph: "cube",
    keywords: ["tea", "coffee", "spice", "biscuit", "pack", "box", "tin", "can", "packet"],
  },
] as const satisfies readonly ProductIconOption[];

export type ProductIconKey = (typeof PRODUCT_ICON_OPTIONS)[number]["key"];

export const DEFAULT_PRODUCT_ICON: ProductIconOption = PRODUCT_ICON_OPTIONS[PRODUCT_ICON_OPTIONS.length - 1]!;

export function isProductIconKey(value: string | null | undefined): value is ProductIconKey {
  return PRODUCT_ICON_OPTIONS.some((option) => option.key === value);
}

export function productIconOption(key: string | null | undefined): ProductIconOption | undefined {
  return PRODUCT_ICON_OPTIONS.find((option) => option.key === key);
}

/** Best option for a product: chosen key first, then name keywords, then the generic pack. */
export function resolveProductIcon(
  iconKey: string | null | undefined,
  productName: string | null | undefined = "",
): ProductIconOption {
  const chosen = productIconOption(iconKey);
  if (chosen) return chosen;
  const name = (productName ?? "").toLowerCase();
  if (name) {
    // Match word starts, not bare substrings: "potatoes" and "potato" both
    // match, but "toilet" must never match the "oil" keyword.
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (const option of PRODUCT_ICON_OPTIONS) {
      if (option.keywords.some((keyword) => words.some((word) => word.startsWith(keyword)))) return option;
    }
  }
  return DEFAULT_PRODUCT_ICON;
}

/** Convenience: the glyph key to hand to <ProductGlyph />. */
export function resolveProductGlyph(
  iconKey: string | null | undefined,
  productName?: string | null,
): GlyphKey {
  return resolveProductIcon(iconKey, productName).glyph;
}
