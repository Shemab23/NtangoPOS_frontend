"use client";

// Branches endpoints (used by the owner desk Branches tab, the dashboard branch
// switcher and the working-set hydration). Page: /owner?tab=branches.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  branchListSchema,
  branchResponseSchema,
  branchesResponseSchema,
  closeBranchBodySchema,
  createBranchBodySchema,
  deleteResponseSchema,
  updateBranchBodySchema,
  type BranchDto,
  type CreateBranchBody,
  type DeleteResponse,
  type UpdateBranchBody,
} from "./schemas";

export function fetchBranches(signal?: AbortSignal): Promise<BranchDto[]> {
  return apiRequest({ method: "GET", path: "/api/branches", responseSchema: branchesResponseSchema, signal }).then(
    (response) => response.branches,
  );
}

export function createBranchRequest(body: CreateBranchBody): Promise<BranchDto> {
  return apiRequest({
    method: "POST",
    path: "/api/branches",
    body,
    bodySchema: createBranchBodySchema,
    responseSchema: branchResponseSchema,
  }).then((response) => response.branch);
}

export function updateBranchRequest(id: string, body: UpdateBranchBody): Promise<BranchDto> {
  return apiRequest({
    method: "PATCH",
    path: `/api/branches/${encodeURIComponent(id)}`,
    body,
    bodySchema: updateBranchBodySchema,
    responseSchema: branchResponseSchema,
  }).then((response) => response.branch);
}

export function closeBranchRequest(id: string): Promise<BranchDto> {
  return apiRequest({
    method: "POST",
    path: `/api/branches/${encodeURIComponent(id)}/close`,
    body: { confirmClose: true as const },
    bodySchema: closeBranchBodySchema,
    responseSchema: branchResponseSchema,
  }).then((response) => response.branch);
}

export function deleteBranchRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/branches/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function useBranches(enabled = true) {
  return useApiQuery({
    key: keys.branches(),
    schema: branchListSchema,
    fetcher: (signal) => fetchBranches(signal),
    enabled,
  });
}

export function useCreateBranch() {
  const invalidate = useInvalidateApi();
  return useApiMutation<BranchDto, CreateBranchBody>({
    mutationFn: createBranchRequest,
    onSuccess: () => invalidate(keys.branches()),
  });
}

export function useUpdateBranch() {
  const invalidate = useInvalidateApi();
  return useApiMutation<BranchDto, { id: string; body: UpdateBranchBody }>({
    mutationFn: ({ id, body }) => updateBranchRequest(id, body),
    onSuccess: () => invalidate(keys.branches()),
  });
}

export function useCloseBranch() {
  const invalidate = useInvalidateApi();
  return useApiMutation<BranchDto, string>({
    mutationFn: closeBranchRequest,
    onSuccess: () => invalidate(keys.branches()),
  });
}

export function useDeleteBranch() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteBranchRequest,
    onSuccess: () => invalidate(keys.branches()),
  });
}
