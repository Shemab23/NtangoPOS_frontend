import type { Product, StockMovement } from "./types";

/** Stock is always derived from movement rows — never stored as a mutable total. */
export function stockLevelsForBranch(movements: StockMovement[], branchId: string): Record<string, number> {
  const levels: Record<string, number> = {};
  for (const movement of movements) {
    if (movement.branchId !== branchId) continue;
    levels[movement.productId] = (levels[movement.productId] ?? 0) + movement.qtyMilli;
  }
  return levels;
}

/** Low stock means level at or below the product's low-stock level (0 counts as out). */
export function isLowStock(levelMilli: number, product: Pick<Product, "lowStock">): boolean {
  return levelMilli <= product.lowStock * 1000;
}
