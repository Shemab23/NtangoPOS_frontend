"use client";

// Sales: idempotent upload by device UUID and the cursor-based delta pull that
// refreshes an offline till's working set.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery } from "./query";
import {
  outboxResponseSchema,
  pullResponseSchema,
  saleResponseSchema,
  syncOutboxBodySchema,
  uploadSaleBodySchema,
  type OutboxResponse,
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

/**
 * Batch-upload device outbox sales to POST /api/sales/sync/outbox. The backend
 * processes each sale idempotently by its device UUID and returns one result
 * per id. The till sync engine sends one sale per call so a single rejected
 * sale cannot roll back the rest of the batch.
 */
export function uploadOutboxRequest(sales: UploadSaleBody[]): Promise<OutboxResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/sales/sync/outbox",
    body: { sales },
    bodySchema: syncOutboxBodySchema,
    responseSchema: outboxResponseSchema,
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

export function useUploadOutbox() {
  return useApiMutation<OutboxResponse, UploadSaleBody[]>({ mutationFn: uploadOutboxRequest });
}

/** Query key for the delta pull, re-exported for invalidation after an outbox sync. */
export const pullKey = (branchId: string) => ["sales", "pull", branchId] as const;

// Keep the keys helper referenced for callers that import it from here.
export { keys };
