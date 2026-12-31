"use client";

// Public partner directory (no auth): the shops that opted into being listed
// with their real catalogue, branches, stock and online-order availability.
// Pages: home partner band, /partners, /partners/[slug].

import { apiRequest } from "./client";
import { useApiQuery } from "./query";
import {
  partnerListSchema,
  partnerResponseSchema,
  partnersResponseSchema,
  publicPartnerDetailSchema,
  type PublicPartnerDetail,
  type PublicPartnerSummary,
} from "./schemas";

export interface PartnerListParams {
  /** Search text: shop name, product name or category. */
  q?: string;
  /** Only shops that accept online orders. */
  onlineOnly?: boolean;
}

export function fetchPartners(
  params: PartnerListParams = {},
  signal?: AbortSignal,
): Promise<PublicPartnerSummary[]> {
  const q = params.q?.trim();
  return apiRequest({
    method: "GET",
    path: "/api/public/partners",
    query: { q: q || undefined, onlineOnly: params.onlineOnly ? "true" : undefined },
    responseSchema: partnersResponseSchema,
    auth: false,
    signal,
  }).then((response) => response.partners);
}

export function fetchPartner(slug: string, signal?: AbortSignal): Promise<PublicPartnerDetail> {
  return apiRequest({
    method: "GET",
    path: `/api/public/partners/${encodeURIComponent(slug)}`,
    responseSchema: partnerResponseSchema,
    auth: false,
    signal,
  }).then((response) => response.partner);
}

export function usePartners(params: PartnerListParams = {}, enabled = true) {
  const q = (params.q ?? "").trim().toLowerCase();
  const onlineOnly = params.onlineOnly === true;
  return useApiQuery({
    key: ["partners", "list", q, onlineOnly],
    schema: partnerListSchema,
    fetcher: (signal) => fetchPartners({ q, onlineOnly }, signal),
    enabled,
    staleTime: 60_000,
  });
}

export function usePartner(slug: string | null | undefined, enabled = true) {
  const clean = (slug ?? "").trim().toLowerCase();
  return useApiQuery({
    key: ["partners", "detail", clean],
    schema: publicPartnerDetailSchema,
    fetcher: (signal) => fetchPartner(clean, signal),
    enabled: enabled && clean.length > 0,
    staleTime: 60_000,
  });
}
