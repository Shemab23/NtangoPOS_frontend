// Pure helpers for the public partner directory (no React, no network), shared
// by the home band, /partners and /partners/[slug] and covered by unit tests.

import type {
  PublicPartnerDetail,
  PublicPartnerProduct,
  PublicPartnerSummary,
} from "@/api/schemas";

export type PartnerStockState = "in" | "out" | "not_stocked";

/** Are there any products at all that the customer can buy right now? */
export function partnerHasStock(partner: Pick<PublicPartnerSummary, "branches">, products: PublicPartnerProduct[]): boolean {
  return products.some((product) => partnerHasProductInStock(partner, product));
}

export function partnerHasProductInStock(
  partner: Pick<PublicPartnerSummary, "branches">,
  product: PublicPartnerProduct,
): boolean {
  return partner.branches.some((branch) => product.stockByBranch[branch.id]?.inStock === true);
}

/** Location line for a shop card. */
export function partnerLocation(partner: Pick<PublicPartnerSummary, "location">, fallback = "Rwanda"): string {
  const location = partner.location?.trim();
  return location ? location : fallback;
}

/** "Open now" availability of a product at the chosen branch (or anywhere). */
export function productStockState(
  product: PublicPartnerProduct,
  branchId: string | null | undefined,
): PartnerStockState {
  if (branchId) {
    const entry = product.stockByBranch[branchId];
    if (!entry) return "not_stocked";
    return entry.inStock ? "in" : "out";
  }
  const anyInStock = Object.values(product.stockByBranch).some((entry) => entry.inStock);
  return anyInStock ? "in" : "out";
}

export interface PartnerProductFilters {
  /** When set, only products in stock at this branch are returned. */
  branchId?: string | null;
  categoryId?: string | null;
  /** Free text matched against product name, category name and SKU. */
  query?: string;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Filter a partner's catalogue:
 *  - a branch returns only what is on the shelf there;
 *  - a category returns that category's products;
 *  - free text is split into words and every word must appear in the product
 *    name, its category name or its SKU.
 */
export function filterPartnerProducts(
  products: PublicPartnerProduct[],
  filters: PartnerProductFilters = {},
): PublicPartnerProduct[] {
  const branchId = filters.branchId || null;
  const categoryId = filters.categoryId || null;
  const tokens = normalize(filters.query ?? "")
    .split(/\s+/)
    .filter(Boolean);

  return products.filter((product) => {
    if (branchId && productStockState(product, branchId) !== "in") return false;
    if (categoryId && product.categoryId !== categoryId) return false;
    if (tokens.length > 0) {
      const haystack = `${product.name} ${product.categoryName ?? ""} ${product.sku ?? ""}`.toLowerCase();
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }
    return true;
  });
}

/** How many of the shop's products are in stock at a branch (or anywhere). */
export function countInStock(
  products: PublicPartnerProduct[],
  branchId: string | null | undefined,
): number {
  return products.filter((product) => productStockState(product, branchId) === "in").length;
}

/** Categories that still have at least one product after stock/search filters. */
export function categoriesWithStock(
  partner: Pick<PublicPartnerDetail, "categoriesList">,
  products: PublicPartnerProduct[],
  branchId: string | null | undefined,
): Array<{ id: string; name: string }> {
  return partner.categoriesList.filter((category) =>
    products.some(
      (product) => product.categoryId === category.id && productStockState(product, branchId) === "in",
    ),
  );
}

/** Short quantity text: 12.000 -> "12", 99.3 -> "99.3". */
export function formatStockQuantity(quantity: number): string {
  if (!Number.isFinite(quantity)) return "0";
  const rounded = Math.round(quantity * 1000) / 1000;
  return String(rounded);
}

/** Build a wa.me link from a shop phone (any punctuation) with a prefilled message. */
export function whatsappOrderLink(phone: string | null | undefined, message: string): string | null {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  if (digits.length < 9) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** tel: link from a shop phone, or null when no usable number is published. */
export function telLink(phone: string | null | undefined): string | null {
  const cleaned = (phone ?? "").trim().replace(/[^\d+]/g, "");
  if (cleaned.replace(/\D/g, "").length < 9) return null;
  return `tel:${cleaned.startsWith("+") ? cleaned : `+${cleaned}`}`;
}
