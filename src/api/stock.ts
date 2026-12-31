"use client";

// Inventory endpoints: derived branch stock levels, the append-only movement
// history, restock and adjustment. Page: /owner?tab=stock.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  adjustBodySchema,
  movementResponseSchema,
  movementsResponseSchema,
  restockBodySchema,
  stockLevelListSchema,
  stockLevelsResponseSchema,
  stockMovementListSchema,
  type AdjustBody,
  type RestockBody,
  type StockLevelDto,
  type StockMovementDto,
} from "./schemas";

export function fetchStockLevels(
  branchId: string,
  options: { lowStockOnly?: boolean; signal?: AbortSignal } = {},
): Promise<StockLevelDto[]> {
  return apiRequest({
    method: "GET",
    path: "/api/inventory/levels",
    query: { branchId, lowStockOnly: options.lowStockOnly ? "true" : undefined },
    responseSchema: stockLevelsResponseSchema,
    signal: options.signal,
  }).then((response) => response.levels);
}

export function fetchMovements(branchId: string, signal?: AbortSignal): Promise<StockMovementDto[]> {
  return apiRequest({
    method: "GET",
    path: "/api/inventory/movements",
    query: { branchId },
    responseSchema: movementsResponseSchema,
    signal,
  }).then((response) => response.movements);
}

export function restockRequest(body: RestockBody): Promise<StockMovementDto> {
  return apiRequest({
    method: "POST",
    path: "/api/inventory/restock",
    body,
    bodySchema: restockBodySchema,
    responseSchema: movementResponseSchema,
  }).then((response) => response.movement);
}

export function adjustStockRequest(body: AdjustBody): Promise<StockMovementDto> {
  return apiRequest({
    method: "POST",
    path: "/api/inventory/adjust",
    body,
    bodySchema: adjustBodySchema,
    responseSchema: movementResponseSchema,
  }).then((response) => response.movement);
}

export function useStockLevels(branchId: string | null | undefined, options: { lowStockOnly?: boolean; enabled?: boolean } = {}) {
  const lowStockOnly = options.lowStockOnly ?? false;
  return useApiQuery({
    key: keys.stockLevels(branchId ?? "none", lowStockOnly),
    schema: stockLevelListSchema,
    fetcher: (signal) => fetchStockLevels(branchId as string, { lowStockOnly, signal }),
    enabled: (options.enabled ?? true) && Boolean(branchId),
  });
}

export function useMovements(branchId: string | null | undefined, enabled = true) {
  return useApiQuery({
    key: keys.movements(branchId ?? "none"),
    schema: stockMovementListSchema,
    fetcher: (signal) => fetchMovements(branchId as string, signal),
    enabled: enabled && Boolean(branchId),
  });
}

export function useRestock() {
  const invalidate = useInvalidateApi();
  return useApiMutation<StockMovementDto, RestockBody>({
    mutationFn: restockRequest,
    onSuccess: () => invalidate(["inventory"]),
  });
}

export function useAdjustStock() {
  const invalidate = useInvalidateApi();
  return useApiMutation<StockMovementDto, AdjustBody>({
    mutationFn: adjustStockRequest,
    onSuccess: () => invalidate(["inventory"]),
  });
}
