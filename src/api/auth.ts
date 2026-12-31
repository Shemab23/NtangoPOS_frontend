"use client";

// Auth endpoints: owner email/password, forced password change, cashier PIN, /me.
// Page: /login.

import { apiRequest } from "./client";
import { useApiMutation } from "./query";
import {
  cashierLoginBodySchema,
  cashierLoginResponseSchema,
  changePasswordBodySchema,
  changePasswordResponseSchema,
  meResponseSchema,
  ownerLoginBodySchema,
  ownerLoginResponseSchema,
  type CashierLoginBody,
  type CashierLoginResponse,
  type ChangePasswordBody,
  type ChangePasswordResponse,
  type OwnerLoginBody,
  type OwnerLoginResponse,
} from "./schemas";

export function loginOwnerRequest(body: OwnerLoginBody): Promise<OwnerLoginResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/auth/owner/login",
    body,
    bodySchema: ownerLoginBodySchema,
    responseSchema: ownerLoginResponseSchema,
    auth: false,
  });
}

export function changeOwnerPasswordRequest(
  body: ChangePasswordBody,
  token?: string | null,
): Promise<ChangePasswordResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/auth/owner/change-password",
    body,
    bodySchema: changePasswordBodySchema,
    responseSchema: changePasswordResponseSchema,
    token,
  });
}

export function loginCashierRequest(body: CashierLoginBody): Promise<CashierLoginResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/auth/cashier/login",
    body,
    bodySchema: cashierLoginBodySchema,
    responseSchema: cashierLoginResponseSchema,
    auth: false,
  });
}

export function fetchMe(token?: string | null) {
  // GET /api/auth/me → { auth: claims }
  return apiRequest({
    method: "GET",
    path: "/api/auth/me",
    responseSchema: meResponseSchema,
    token,
  }).then((response) => response.auth);
}

export function useOwnerLogin(options: {
  onSuccess?: (data: OwnerLoginResponse, variables: OwnerLoginBody) => void | Promise<void>;
}) {
  return useApiMutation<OwnerLoginResponse, OwnerLoginBody>({
    mutationFn: loginOwnerRequest,
    onSuccess: options.onSuccess,
  });
}

export function useChangeOwnerPassword(options: {
  onSuccess?: (data: ChangePasswordResponse, variables: ChangePasswordBody) => void | Promise<void>;
}) {
  return useApiMutation<ChangePasswordResponse, ChangePasswordBody>({
    mutationFn: (body) => changeOwnerPasswordRequest(body),
    onSuccess: options.onSuccess,
  });
}

export function useCashierLogin(options: {
  onSuccess?: (data: CashierLoginResponse, variables: CashierLoginBody) => void | Promise<void>;
}) {
  return useApiMutation<CashierLoginResponse, CashierLoginBody>({
    mutationFn: loginCashierRequest,
    onSuccess: options.onSuccess,
  });
}
