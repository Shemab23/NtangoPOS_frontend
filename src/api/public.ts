"use client";

// Public, unauthenticated endpoints: the login business picker and the contact
// / bug / incident report intake. Pages: /login, home contact section.

import { apiRequest } from "./client";
import { useApiMutation, useApiQuery } from "./query";
import {
  createContactReportBodySchema,
  createContactReportResponseSchema,
  publicTenantSchema,
  publicTenantsResponseSchema,
  type CreateContactReportBody,
  type CreateContactReportResponse,
  type PublicTenant,
} from "./schemas";

export function fetchPublicTenants(signal?: AbortSignal): Promise<PublicTenant[]> {
  return apiRequest({
    method: "GET",
    path: "/api/public/tenants",
    responseSchema: publicTenantsResponseSchema,
    auth: false,
    signal,
  }).then((response) => response.tenants);
}

export function createContactReportRequest(
  body: CreateContactReportBody,
): Promise<CreateContactReportResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/public/contact-reports",
    body,
    bodySchema: createContactReportBodySchema,
    responseSchema: createContactReportResponseSchema,
    auth: false,
  });
}

export function usePublicTenants(enabled = true) {
  return useApiQuery({
    key: ["public", "tenants"],
    schema: publicTenantSchema.array(),
    fetcher: (signal) => fetchPublicTenants(signal),
    enabled,
    staleTime: 60_000,
  });
}

export function useCreateContactReport() {
  return useApiMutation<CreateContactReportResponse, CreateContactReportBody>({
    mutationFn: createContactReportRequest,
  });
}
