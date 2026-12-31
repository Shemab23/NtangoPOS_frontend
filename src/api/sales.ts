"use client";

// Sales: idempotent upload by device UUID and the cursor-based delta pull that
// refreshes an offline till's working set.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery } from "./query";
import {
  pullResponseSchema,
  saleResponseSchema,
  uploadSaleBodySchema,
  type PullResponse,
  type UploadSaleBody,
} from "./schemas";

export interface UploadSaleResult {
  sale: { id: string; receiptNumber: string };
  deduplicated: boolean;
}

export function uploadSaleRequest(body: UploadSaleBody): Promise<UploadSaleResult> {
  return apiRequest({
    method: "POST",
    path: "/api/sales",
    body,
    bodySchema: uploadSaleBodySchema,
    responseSchema: saleResponseSchema,
  });
}

export function pullDeltasRequest(branchId: string, cursor: number, signal?: AbortSignal): Promise<PullResponse> {
  return apiRequest({
    method: "GET",
    path: "/api/sales/sync/pull",
    query: { branchId, cursor },
    responseSchema: pullResponseSchema,
    signal,
  });
}

export function usePullDeltas(branchId: string | null | undefined, cursor: number, enabled = true) {
  return useApiQuery({
    key: ["sales", "pull", branchId ?? "none", cursor],
    schema: pullResponseSchema,
    fetcher: (signal) => pullDeltasRequest(branchId as string, cursor, signal),
    enabled: enabled && Boolean(branchId),
    staleTime: 10_000,
    cache: false,
  });
}

export function useUploadSale() {
  return useApiMutation<UploadSaleResult, UploadSaleBody>({ mutationFn: uploadSaleRequest });
}

/** Query key for the delta pull, re-exported for invalidation after an outbox sync. */
export const pullKey = (branchId: string) => ["sales", "pull", branchId] as const;

// Keep the keys helper referenced for callers that import it from here.
export { keys };
