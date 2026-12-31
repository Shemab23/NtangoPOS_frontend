"use client";

// Tenant profile, flags, receipt & loyalty settings and the audit trail.
// Pages: /owner?tab=receipt, /owner?tab=plan.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  auditLogListSchema,
  auditLogsResponseSchema,
  flagsResponseSchema,
  tenantFlagsSchema,
  tenantResponseSchema,
  tenantSchema,
  updateTenantSettingsBodySchema,
  type AuditLogDto,
  type TenantDto,
  type TenantFlagsDto,
  type UpdateTenantSettingsBody,
} from "./schemas";

export function fetchTenant(signal?: AbortSignal): Promise<TenantDto> {
  return apiRequest({ method: "GET", path: "/api/tenant", responseSchema: tenantResponseSchema, signal }).then(
    (response) => response.tenant,
  );
}

export function fetchTenantFlags(signal?: AbortSignal): Promise<TenantFlagsDto> {
  return apiRequest({ method: "GET", path: "/api/tenant/flags", responseSchema: flagsResponseSchema, signal }).then(
    (response) => response.flags,
  );
}

export function updateTenantSettingsRequest(body: UpdateTenantSettingsBody): Promise<TenantDto> {
  return apiRequest({
    method: "PATCH",
    path: "/api/tenant/settings",
    body,
    bodySchema: updateTenantSettingsBodySchema,
    responseSchema: tenantResponseSchema,
  }).then((response) => response.tenant);
}

export function fetchAuditLogs(signal?: AbortSignal): Promise<AuditLogDto[]> {
  return apiRequest({ method: "GET", path: "/api/tenant/audit-logs", responseSchema: auditLogsResponseSchema, signal }).then(
    (response) => response.logs,
  );
}

export function useTenant(enabled = true) {
  return useApiQuery({ key: keys.tenant(), schema: tenantSchema, fetcher: (signal) => fetchTenant(signal), enabled });
}

export function useTenantFlags(enabled = true) {
  return useApiQuery({ key: keys.flags(), schema: tenantFlagsSchema, fetcher: (signal) => fetchTenantFlags(signal), enabled });
}

export function useAuditLogs(enabled = true) {
  return useApiQuery({ key: keys.auditLogs(), schema: auditLogListSchema, fetcher: (signal) => fetchAuditLogs(signal), enabled });
}

export function useUpdateTenantSettings() {
  const invalidate = useInvalidateApi();
  return useApiMutation<TenantDto, UpdateTenantSettingsBody>({
    mutationFn: updateTenantSettingsRequest,
    onSuccess: () => invalidate(["tenant"]),
  });
}
