"use client";

// Sales summaries, CSV export and the outbox. Pages: /dashboard, /owner?tab=reports.

import { apiRequest, buildApiUrl, getApiToken } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery } from "./query";
import { ApiError } from "./errors";
import {
  dailySummaryResponseSchema,
  dailySummarySchema,
  syncOutboxBodySchema,
  outboxResponseSchema,
  type DailySummaryDto,
  type OutboxResponse,
  type UploadSaleBody,
} from "./schemas";

export interface DailySummaryParams {
  date: string;
  /** Owners: optional branch filter. Cashiers are scoped to their branch by the API. */
  branchId?: string | null;
}

export function fetchDailySummary(params: DailySummaryParams, signal?: AbortSignal): Promise<DailySummaryDto> {
  return apiRequest({
    method: "GET",
    path: "/api/sales/summary/daily",
    query: { date: params.date, branchId: params.branchId ?? undefined },
    responseSchema: dailySummaryResponseSchema,
    signal,
  }).then((response) => response.summary);
}

export function useDailySummary(params: DailySummaryParams, enabled = true) {
  return useApiQuery({
    key: keys.dailySummary(params.date, params.branchId),
    schema: dailySummarySchema,
    fetcher: (signal) => fetchDailySummary(params, signal),
    enabled,
    refetchInterval: 60_000,
  });
}

export interface SalesCsvFilters {
  from?: string;
  to?: string;
  branchId?: string;
  cashierId?: string;
  paymentMethod?: "cash" | "ussd";
  productId?: string;
  categoryId?: string;
  customerId?: string;
  saleId?: string;
}

/** GET /api/sales/export.csv → text/csv. Auth header is attached manually because this is a download. */
export async function fetchSalesCsv(filters: SalesCsvFilters, options: { baseUrl?: string; fetchImpl?: typeof fetch } = {}): Promise<string> {
  const token = getApiToken();
  const url = buildApiUrl("/api/sales/export.csv", { ...filters }, options.baseUrl);
  if (!token) {
    throw new ApiError({ code: "UNAUTHORIZED", message: "You need to sign in to continue.", status: 401 });
  }
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)(url, { headers: { Authorization: `Bearer ${token}`, Accept: "text/csv" } });
  } catch {
    throw new ApiError({ code: "NETWORK", message: "Could not reach the server. Check your internet connection.", kind: "offline" });
  }
  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      // keep null
    }
    const body = (payload ?? {}) as { error?: string; message?: string };
    throw new ApiError({
      code: body.error ?? `HTTP_${response.status}`,
      message: body.message ?? `Export failed (${response.status})`,
      status: response.status,
    });
  }
  return response.text();
}

export function useExportSalesCsv() {
  return useApiMutation<string, SalesCsvFilters>({ mutationFn: (filters) => fetchSalesCsv(filters) });
}

// Outbox batch upload is also called directly by the offline sync bridge.
export function syncOutboxRequest(sales: UploadSaleBody[]): Promise<OutboxResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/sales/sync/outbox",
    body: { sales },
    bodySchema: syncOutboxBodySchema,
    responseSchema: outboxResponseSchema,
  });
}

export function useSyncOutbox() {
  return useApiMutation<OutboxResponse, UploadSaleBody[]>({ mutationFn: syncOutboxRequest });
}
