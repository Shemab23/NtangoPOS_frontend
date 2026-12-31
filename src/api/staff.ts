"use client";

// Users / cashiers endpoints. Page: /owner?tab=staff (owner only on the API).

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  createCashierBodySchema,
  deleteResponseSchema,
  resetPinBodySchema,
  userListSchema,
  userResponseSchema,
  usersResponseSchema,
  type CreateCashierBody,
  type DeleteResponse,
  type UserDto,
} from "./schemas";

export function fetchUsers(signal?: AbortSignal): Promise<UserDto[]> {
  return apiRequest({ method: "GET", path: "/api/users", responseSchema: usersResponseSchema, signal }).then(
    (response) => response.users,
  );
}

export function createCashierRequest(body: CreateCashierBody): Promise<UserDto> {
  return apiRequest({
    method: "POST",
    path: "/api/users/cashiers",
    body,
    bodySchema: createCashierBodySchema,
    responseSchema: userResponseSchema,
  }).then((response) => response.user);
}

export function resetCashierPinRequest(id: string, newPin: string): Promise<UserDto> {
  return apiRequest({
    method: "PATCH",
    path: `/api/users/${encodeURIComponent(id)}/pin`,
    body: { newPin },
    bodySchema: resetPinBodySchema,
    responseSchema: userResponseSchema,
  }).then((response) => response.user);
}

export function setCashierActiveRequest(id: string, active: boolean): Promise<UserDto> {
  return apiRequest({
    method: "POST",
    path: `/api/users/${encodeURIComponent(id)}/${active ? "reactivate" : "deactivate"}`,
    responseSchema: userResponseSchema,
  }).then((response) => response.user);
}

export function deleteCashierRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/users/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function useUsers(enabled = true) {
  return useApiQuery({ key: keys.users(), schema: userListSchema, fetcher: (signal) => fetchUsers(signal), enabled });
}

export function useCreateCashier() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UserDto, CreateCashierBody>({
    mutationFn: createCashierRequest,
    onSuccess: () => invalidate(keys.users()),
  });
}

export function useResetCashierPin() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UserDto, { id: string; newPin: string }>({
    mutationFn: ({ id, newPin }) => resetCashierPinRequest(id, newPin),
    onSuccess: () => invalidate(keys.users()),
  });
}

export function useSetCashierActive() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UserDto, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setCashierActiveRequest(id, active),
    onSuccess: () => invalidate(keys.users()),
  });
}

export function useDeleteCashier() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteCashierRequest,
    onSuccess: () => invalidate(keys.users()),
  });
}
