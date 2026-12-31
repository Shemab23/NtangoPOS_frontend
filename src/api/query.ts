"use client";

// Small TanStack Query wrappers used by every per-page API file.
//
// useApiQuery adds three things on top of useQuery:
//   1. the response is validated by the schema in the per-page fetcher already;
//      the same schema is used to validate the offline cache copy;
//   2. it exposes one of four explicit states — loading | success | offline | error —
//      so each component can render its actual / *_loading / *_offline variant;
//   3. on every success the payload is written to localStorage for offline use.
//
// useApiMutation normalises every failure to an ApiError.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ZodType } from "zod";
import { readCached, writeCached, type CachedEntry } from "./cache";
import { isOfflineError, toApiError, type ApiError } from "./errors";

export type ApiQueryStatus = "loading" | "success" | "offline" | "error";

export interface ApiQueryResult<T> {
  status: ApiQueryStatus;
  data: T | undefined;
  error: ApiError | null;
  source: "live" | "cache" | "none";
  savedAt: string | null;
  isFetching: boolean;
  refetch: () => void;
}

export interface UseApiQueryOptions<T> {
  /** Query key without the "api" namespace prefix (e.g. ["branches", tenantId]). */
  key: readonly unknown[];
  /** Schema used to validate the cached copy read back from localStorage. */
  schema: ZodType<T>;
  fetcher: (signal: AbortSignal) => Promise<T>;
  enabled?: boolean;
  staleTime?: number;
  refetchInterval?: number | false;
  /** Set false for data that must never be persisted (default true). */
  cache?: boolean;
}

export function useApiQuery<T>({
  key,
  schema,
  fetcher,
  enabled = true,
  staleTime,
  refetchInterval,
  cache = true,
}: UseApiQueryOptions<T>): ApiQueryResult<T> {
  const keySignature = JSON.stringify(key);
  const stableKey = useMemo(() => JSON.parse(keySignature) as unknown[], [keySignature]);
  const [cached, setCached] = useState<CachedEntry<T> | null>(null);

  // Keep the latest fetcher/schema without making them query dependencies.
  const fetcherRef = useRef(fetcher);
  const schemaRef = useRef(schema);
  useEffect(() => {
    fetcherRef.current = fetcher;
    schemaRef.current = schema;
  });

  const query = useQuery<T, ApiError>({
    queryKey: ["api", ...stableKey],
    queryFn: ({ signal }) =>
      fetcherRef.current(signal).catch((error: unknown) => {
        throw toApiError(error);
      }),
    enabled,
    staleTime,
    refetchInterval,
  });

  const queryData = query.data;

  // Read the cached copy on mount / when the query key changes.
  useEffect(() => {
    if (!cache) {
      // Syncing React state with the external localStorage cache.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCached(null);
      return;
    }
    setCached(readCached(schemaRef.current, stableKey));
  }, [cache, stableKey]);

  // Mirror every successful payload into the offline cache.
  useEffect(() => {
    if (!cache || queryData === undefined) return;
    const entry = writeCached(stableKey, queryData);
    // Syncing React state with the external localStorage cache.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (entry) setCached(entry);
  }, [cache, stableKey, queryData]);

  const { refetch: rawRefetch } = query;
  const refetch = useCallback(() => {
    void rawRefetch();
  }, [rawRefetch]);

  const hasLive = queryData !== undefined;
  const data = hasLive ? queryData : cached?.data;
  const source: ApiQueryResult<T>["source"] = hasLive ? "live" : cached ? "cache" : "none";
  const error = query.error ?? null;

  let status: ApiQueryStatus;
  if (hasLive && !query.isError) {
    status = "success";
  } else if (error) {
    status = isOfflineError(error) ? "offline" : "error";
  } else if (query.isPending) {
    status = "loading";
  } else {
    status = data !== undefined ? "success" : "loading";
  }

  return {
    status,
    data,
    error,
    source,
    savedAt: cached?.savedAt ?? null,
    isFetching: query.isFetching,
    refetch,
  };
}

/** Invalidate one or more API queries (pass keys without the "api" prefix). */
export function useInvalidateApi(): (...keys: Array<readonly unknown[]>) => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    async (...keys: Array<readonly unknown[]>) => {
      await Promise.all(
        keys.map((key) => queryClient.invalidateQueries({ queryKey: ["api", ...key] }, { cancelRefetch: false })),
      );
    },
    [queryClient],
  );
}

export interface UseApiMutationOptions<TData, TVariables> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  onSuccess?: (data: TData, variables: TVariables) => void | Promise<void>;
  onError?: (error: ApiError, variables: TVariables) => void;
  onSettled?: (data: TData | undefined, error: ApiError | null, variables: TVariables) => void;
}

export function useApiMutation<TData, TVariables = void>(options: UseApiMutationOptions<TData, TVariables>) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  return useMutation<TData, ApiError, TVariables>({
    mutationFn: (variables) =>
      optionsRef.current.mutationFn(variables).catch((error: unknown) => {
        throw toApiError(error);
      }),
    onSuccess: (data, variables) => optionsRef.current.onSuccess?.(data, variables),
    onError: (error, variables) => optionsRef.current.onError?.(error, variables),
    onSettled: (data, error, variables) => optionsRef.current.onSettled?.(data ?? undefined, error ?? null, variables),
  });
}
