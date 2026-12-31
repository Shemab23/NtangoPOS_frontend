// TanStack Query client wired to the connection state machine.
//
// - queries retry 3 times only when the failure is a connection failure
//   (see shouldRetryApi); server-side errors (4xx/5xx, validation) never retry;
// - each scheduled retry emits `request_retrying` so the UI can show
//   "Reconnecting… retry n of 3";
// - the final query/mutation outcome feeds `request_succeeded` / `request_failed`.

import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import {
  emitConnectionEvent,
  shouldRetryApi,
  type ConnectionEvent,
} from "./connection";
import { isOfflineError, toApiError } from "./errors";

export interface ApiQueryClientOptions {
  /** Inject a custom emitter (tests). Defaults to the shared connection bus. */
  emit?: (event: ConnectionEvent) => void;
}

export function createApiQueryClient(options: ApiQueryClientOptions = {}): QueryClient {
  const emit = options.emit ?? emitConnectionEvent;

  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        networkMode: "always",
        retry: (failureCount, error) => {
          const retry = shouldRetryApi(failureCount, error);
          if (retry) {
            emit({
              type: "request_retrying",
              attempt: failureCount + 1,
              message: toApiError(error).message,
            });
          }
          return retry;
        },
        retryDelay: (attemptIndex) => Math.min(400 * 2 ** attemptIndex, 3000),
      },
      mutations: {
        retry: false,
        networkMode: "always",
      },
    },
    queryCache: new QueryCache({
      onSuccess: () => emit({ type: "request_succeeded" }),
      onError: (error) =>
        emit({
          type: "request_failed",
          offline: isOfflineError(error),
          message: toApiError(error).message,
        }),
    }),
    mutationCache: new MutationCache({
      onSuccess: () => emit({ type: "request_succeeded" }),
      onError: (error) =>
        emit({
          type: "request_failed",
          offline: isOfflineError(error),
          message: toApiError(error).message,
        }),
    }),
  });
}
