"use client";

// USSD payment intents: create (idempotent by device UUID), human confirm, cancel.
// A person always confirms; the API only records that confirmation.

import { apiRequest } from "./client";
import { useApiMutation } from "./query";
import {
  cancelIntentBodySchema,
  confirmIntentBodySchema,
  createIntentBodySchema,
  intentResponseSchema,
  type CancelIntentBody,
  type ConfirmIntentBody,
  type CreateIntentBody,
  type CreateIntentResponse,
} from "./schemas";

export function createPaymentIntentRequest(body: CreateIntentBody): Promise<CreateIntentResponse> {
  return apiRequest({
    method: "POST",
    path: "/api/payments/intents",
    body,
    bodySchema: createIntentBodySchema,
    responseSchema: intentResponseSchema,
  });
}

export function confirmPaymentIntentRequest(intentId: string, body: ConfirmIntentBody): Promise<CreateIntentResponse> {
  return apiRequest({
    method: "POST",
    path: `/api/payments/intents/${encodeURIComponent(intentId)}/confirm`,
    body,
    bodySchema: confirmIntentBodySchema,
    responseSchema: intentResponseSchema,
  });
}

export function cancelPaymentIntentRequest(intentId: string, body: CancelIntentBody): Promise<CreateIntentResponse> {
  return apiRequest({
    method: "POST",
    path: `/api/payments/intents/${encodeURIComponent(intentId)}/cancel`,
    body,
    bodySchema: cancelIntentBodySchema,
    responseSchema: intentResponseSchema,
  });
}

export function useCreatePaymentIntent() {
  return useApiMutation<CreateIntentResponse, CreateIntentBody>({ mutationFn: createPaymentIntentRequest });
}

export function useConfirmPaymentIntent() {
  return useApiMutation<CreateIntentResponse, { intentId: string; payerName: string; saleId?: string }>({
    mutationFn: ({ intentId, payerName, saleId }) =>
      confirmPaymentIntentRequest(intentId, { payerName, ...(saleId ? { saleId } : {}) }),
  });
}

export function useCancelPaymentIntent() {
  return useApiMutation<CreateIntentResponse, { intentId: string; reason: string }>({
    mutationFn: ({ intentId, reason }) => cancelPaymentIntentRequest(intentId, { reason }),
  });
}
