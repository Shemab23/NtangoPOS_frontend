"use client";

// USSD channel endpoints (data-driven templates, never hard-coded codes).
// Page: /owner?tab=channels.

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  channelBodySchema,
  channelListSchema,
  channelResponseSchema,
  channelsResponseSchema,
  deleteResponseSchema,
  previewBodySchema,
  previewResponseSchema,
  updateChannelBodySchema,
  type ChannelBody,
  type DeleteResponse,
  type UpdateChannelBody,
  type UssdChannelDto,
  type UssdPreviewDto,
} from "./schemas";

export function fetchChannels(activeOnly = false, signal?: AbortSignal): Promise<UssdChannelDto[]> {
  return apiRequest({
    method: "GET",
    path: "/api/ussd-channels",
    query: { activeOnly: activeOnly ? "true" : undefined },
    responseSchema: channelsResponseSchema,
    signal,
  }).then((response) => response.channels);
}

export function createChannelRequest(body: ChannelBody): Promise<UssdChannelDto> {
  return apiRequest({
    method: "POST",
    path: "/api/ussd-channels",
    body,
    bodySchema: channelBodySchema,
    responseSchema: channelResponseSchema,
  }).then((response) => response.channel);
}

export function updateChannelRequest(id: string, body: UpdateChannelBody): Promise<UssdChannelDto> {
  return apiRequest({
    method: "PATCH",
    path: `/api/ussd-channels/${encodeURIComponent(id)}`,
    body,
    bodySchema: updateChannelBodySchema,
    responseSchema: channelResponseSchema,
  }).then((response) => response.channel);
}

export function setChannelActiveRequest(id: string, active: boolean): Promise<UssdChannelDto> {
  return apiRequest({
    method: active ? "PATCH" : "POST",
    path: active ? `/api/ussd-channels/${encodeURIComponent(id)}` : `/api/ussd-channels/${encodeURIComponent(id)}/deactivate`,
    ...(active ? { body: { isActive: true }, bodySchema: updateChannelBodySchema } : {}),
    responseSchema: channelResponseSchema,
  }).then((response) => response.channel);
}

export function deleteChannelRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/ussd-channels/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function previewChannelRequest(id: string, amountRwf: number): Promise<UssdPreviewDto> {
  return apiRequest({
    method: "POST",
    path: `/api/ussd-channels/${encodeURIComponent(id)}/preview`,
    body: { amountRwf },
    bodySchema: previewBodySchema,
    responseSchema: previewResponseSchema,
  }).then((response) => response.preview);
}

export function useChannels(enabled = true) {
  return useApiQuery({ key: keys.channels(), schema: channelListSchema, fetcher: (signal) => fetchChannels(false, signal), enabled });
}

export function useCreateChannel() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UssdChannelDto, ChannelBody>({
    mutationFn: createChannelRequest,
    onSuccess: () => invalidate(keys.channels()),
  });
}

export function useUpdateChannel() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UssdChannelDto, { id: string; body: UpdateChannelBody }>({
    mutationFn: ({ id, body }) => updateChannelRequest(id, body),
    onSuccess: () => invalidate(keys.channels()),
  });
}

export function useSetChannelActive() {
  const invalidate = useInvalidateApi();
  return useApiMutation<UssdChannelDto, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setChannelActiveRequest(id, active),
    onSuccess: () => invalidate(keys.channels()),
  });
}

export function useDeleteChannel() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteChannelRequest,
    onSuccess: () => invalidate(keys.channels()),
  });
}

export function useChannelPreview() {
  return useApiMutation<UssdPreviewDto, { id: string; amountRwf: number }>({
    mutationFn: ({ id, amountRwf }) => previewChannelRequest(id, amountRwf),
  });
}
