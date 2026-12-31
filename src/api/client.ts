// Generic API wrapper for the NtangoPOS backend.
//
//   apiRequest({ method: "GET",  path: "/api/branches", responseSchema: branchesResponseSchema })
//   apiRequest({ method: "POST", path: "/api/branches", body, bodySchema, responseSchema })
//
// The caller passes the intended response type as a Zod schema; the wrapper
// validates the request body against bodySchema (when given) and the decoded
// response against responseSchema. Anything that does not match is rejected
// with an ApiError instead of leaking a wrong shape into the UI.

import type { ZodType } from "zod";
import { ApiError, apiErrorFromPayload, issuesFromZod } from "./errors";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export type QueryValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions<TResponse, TBody = undefined> {
  method: HttpMethod;
  /** Endpoint path beginning with "/api/". Query strings may be passed in `query`. */
  path: string;
  query?: Record<string, QueryValue>;
  /** Parsed JSON body (not used for GET). */
  body?: TBody;
  /** When present, the body is validated against this schema before the request leaves. */
  bodySchema?: ZodType<TBody>;
  /** The intended response type, used as a runtime validator. */
  responseSchema: ZodType<TResponse>;
  /** "text" is used for the CSV export endpoint; defaults to "json". */
  responseType?: "json" | "text";
  /** Attach "Authorization: Bearer <token>". Defaults to true. */
  auth?: boolean;
  /** Explicit token override (used right after login before the store updates). */
  token?: string | null;
  /** Defaults to NEXT_PUBLIC_BACKEND_URL. */
  baseUrl?: string;
  /** Defaults to globalThis.fetch. Injected in tests. */
  fetchImpl?: typeof fetch;
  /** Caller cancellation (aborts are reported with code ABORTED and never retried). */
  signal?: AbortSignal;
  /** Per-request timeout in milliseconds. */
  timeoutMs?: number;
}

export const DEFAULT_API_TIMEOUT_MS = 15_000;
export const FALLBACK_BASE_URL = "http://localhost:4000";

// ------------------------------------------------------------------ token + base url

let apiToken: string | null = null;

/** The in-memory bearer token used by apiRequest. */
export function setApiToken(token: string | null): void {
  apiToken = token;
}

export function getApiToken(): string | null {
  return apiToken;
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL;
  return (configured && configured.trim() ? configured.trim() : FALLBACK_BASE_URL).replace(/\/+$/, "");
}

/**
 * Lightweight reachability probe for the connection pill's "Try again".
 * Resolves when the backend answers at all (even 401/403/404); rejects with
 * an offline-kind ApiError when the network cannot reach it.
 */
export async function pingBackend(
  options: { baseUrl?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<void> {
  if (isBrowserOffline()) {
    throw new ApiError({
      code: "OFFLINE",
      message: "This device is offline.",
      kind: "offline",
    });
  }
  const url = buildApiUrl("/api/auth/me", undefined, options.baseUrl ?? getApiBaseUrl());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 6_000);
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getApiToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await (options.fetchImpl ?? fetch)(url, { method: "GET", headers, signal: controller.signal });
    if (response.status >= 500) {
      throw new ApiError({
        code: `HTTP_${response.status}`,
        message: "The server is having trouble right now.",
        status: response.status,
        kind: "server",
      });
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError({
      code: isBrowserOffline() ? "OFFLINE" : "NETWORK",
      message: isBrowserOffline()
        ? "This device is offline."
        : "Could not reach the server. Check your internet connection.",
      kind: "offline",
    });
  } finally {
    clearTimeout(timer);
  }
}

export function buildApiUrl(path: string, query?: Record<string, QueryValue>, baseUrl: string = getApiBaseUrl()): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const params = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return `${baseUrl.replace(/\/+$/, "")}${cleanPath}${search ? `?${search}` : ""}`;
}

/** Browser offline hint. Undefined navigator (SSR, Node tests) counts as online. */
export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

// ------------------------------------------------------------------ request

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

async function readErrorPayload(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  } catch {
    return null;
  }
}

export async function apiRequest<TResponse, TBody = undefined>(
  options: ApiRequestOptions<TResponse, TBody>,
): Promise<TResponse> {
  const {
    method,
    path,
    query,
    body,
    bodySchema,
    responseSchema,
    responseType = "json",
    auth = true,
    token,
    baseUrl,
    fetchImpl,
    signal,
    timeoutMs = DEFAULT_API_TIMEOUT_MS,
  } = options;

  // 1. Validate the body against its schema before anything leaves the device.
  if (body !== undefined && bodySchema) {
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      const issues = issuesFromZod(parsed.error.issues);
      throw new ApiError({
        code: "INVALID_BODY",
        message: issues[0]?.message ?? "The request body is not valid.",
        issues,
        kind: "validation",
      });
    }
  }

  // 2. Resolve auth: protected endpoints need a bearer token.
  const resolvedToken = token !== undefined ? token : apiToken;
  if (auth && !resolvedToken) {
    throw new ApiError({
      code: "UNAUTHORIZED",
      message: "You need to sign in to continue.",
      status: 401,
      kind: "unauthorized",
    });
  }

  // 3. Know when the device is already offline: no point waiting on the network.
  if (isBrowserOffline()) {
    throw new ApiError({
      code: "OFFLINE",
      message: "You are offline. Check your internet connection.",
      kind: "offline",
    });
  }

  const url = buildApiUrl(path, query, baseUrl ?? getApiBaseUrl());
  const headers: Record<string, string> = { Accept: responseType === "text" ? "text/csv, text/plain" : "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && resolvedToken) headers.Authorization = `Bearer ${resolvedToken}`;

  // 4. Timeout + caller signal.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onCallerAbort, { once: true });
  }

  let response: Response;
  try {
    response = await (fetchImpl ?? fetch)(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      throw new ApiError({
        code: "TIMEOUT",
        message: "The connection timed out. Check your internet and try again.",
        kind: "timeout",
      });
    }
    if (signal?.aborted) {
      throw new ApiError({ code: "ABORTED", message: "Request cancelled.", kind: "aborted" });
    }
    // Some environments (and our mocks) throw AbortError when fetch is aborted for other reasons.
    if (isAbortError(error) && !isBrowserOffline()) {
      throw new ApiError({ code: "NETWORK", message: "The connection was interrupted. Try again.", kind: "offline" });
    }
    throw new ApiError({
      code: isBrowserOffline() ? "OFFLINE" : "NETWORK",
      message: isBrowserOffline()
        ? "You are offline. Check your internet connection."
        : "Could not reach the server. Check your internet connection.",
      kind: "offline",
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }

  // 5. HTTP errors → ApiError built from the backend's error payload.
  if (!response.ok) {
    throw apiErrorFromPayload(response.status, await readErrorPayload(response));
  }

  // 6. Decode.
  let raw: unknown;
  try {
    if (responseType === "text") {
      raw = await response.text();
    } else {
      const textBody = await response.text();
      raw = textBody ? (JSON.parse(textBody) as unknown) : null;
    }
  } catch {
    throw new ApiError({
      code: "INVALID_RESPONSE",
      message: "The server sent a response we could not read.",
      status: response.status,
      kind: "invalid_response",
    });
  }

  // 7. Validate the decoded payload against the intended response type.
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError({
      code: "INVALID_RESPONSE",
      message: "The server sent an unexpected response shape.",
      status: response.status,
      kind: "invalid_response",
      issues: issuesFromZod(parsed.error.issues),
    });
  }

  return parsed.data;
}
