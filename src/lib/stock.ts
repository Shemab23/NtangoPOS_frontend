import type { Product, Sale, StockMovement } from "./types";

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

/** Structural slice of state the till stock selector needs. */
export interface TillStockSource {
  stockMovements: StockMovement[];
  sales: Sale[];
  serverStock?: { branchId: string; levels: Record<string, number> } | null;
}

/**
 * Stock shown on the till for a branch.
 *
 * Once a pull has supplied an authoritative last-known figure
 * (`serverStock`), use it and subtract only the sales still waiting in the
 * outbox — the server figure does not include those yet. Synced sales are
 * already reflected server-side. Before the first pull (bundled demo
 * snapshot), derive levels from the local movement ledger as before.
 */
export function tillStockLevels(state: TillStockSource, branchId: string): Record<string, number> {
  const server = state.serverStock;
  if (server && server.branchId === branchId) {
    const levels: Record<string, number> = { ...server.levels };
    for (const sale of state.sales) {
      if (sale.synced || sale.branchId !== branchId) continue;
      for (const line of sale.lines) {
        levels[line.productId] = (levels[line.productId] ?? 0) - line.qtyMilli;
      }
    }
    return levels;
  }
  return stockLevelsForBranch(state.stockMovements, branchId);
}
