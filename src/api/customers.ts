"use client";

// Customer book (name only, loyalty marks). Used by the till autocomplete and
// refreshed after sales.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  customerListSchema,
  customerResponseSchema,
  customersResponseSchema,
  upsertCustomerBodySchema,
  type CustomerDto,
} from "./schemas";

export function fetchCustomers(q = "", signal?: AbortSignal): Promise<CustomerDto[]> {
  return apiRequest({
    method: "GET",
    path: "/api/customers",
    query: { q: q.trim() || undefined },
    responseSchema: customersResponseSchema,
    signal,
  }).then((response) => response.customers);
}

export function upsertCustomerRequest(name: string): Promise<CustomerDto> {
  return apiRequest({
    method: "POST",
    path: "/api/customers",
    body: { name },
    bodySchema: upsertCustomerBodySchema,
    responseSchema: customerResponseSchema,
  }).then((response) => response.customer);
}

export function useCustomers(q = "", enabled = true) {
  return useApiQuery({
    key: keys.customers(q.trim().toLowerCase()),
    schema: customerListSchema,
    fetcher: (signal) => fetchCustomers(q, signal),
    enabled,
  });
}

export function useUpsertCustomer() {
  const invalidate = useInvalidateApi();
  return useApiMutation<CustomerDto, string>({
    mutationFn: upsertCustomerRequest,
    onSuccess: () => invalidate(["customers"]),
  });
}
