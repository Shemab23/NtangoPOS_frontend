// One error shape for everything that can go wrong in the API layer.

export interface ApiIssue {
  path: string;
  message: string;
}

export type ApiErrorKind =
  | "offline"
  | "timeout"
  | "aborted"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "validation"
  | "conflict"
  | "server"
  | "client"
  | "invalid_response";

export interface ApiErrorInit {
  code: string;
  message: string;
  status?: number;
  kind?: ApiErrorKind;
  issues?: ApiIssue[];
  details?: unknown;
}

const OFFLINE_CODES = new Set(["OFFLINE", "NETWORK", "TIMEOUT"]);

function kindForStatus(status: number): ApiErrorKind {
  if (status === 400 || status === 422) return "validation";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status >= 500) return "server";
  return "client";
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly kind: ApiErrorKind;
  readonly issues?: ApiIssue[];
  readonly details?: unknown;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = "ApiError";
    this.code = init.code;
    this.status = init.status ?? 0;
    this.kind = init.kind ?? (init.status ? kindForStatus(init.status) : "client");
    this.issues = init.issues;
    this.details = init.details;
  }

  /** The request never reached the server (or timed out on the way). */
  get offline(): boolean {
    return this.kind === "offline" || this.kind === "timeout" || OFFLINE_CODES.has(this.code);
  }

  /** Timed out or lost the network: worth trying again automatically. */
  get retryable(): boolean {
    return this.kind === "offline" || this.kind === "timeout";
  }

  get isAuthError(): boolean {
    return this.kind === "unauthorized";
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Errors that mean "we could not reach the server", as opposed to the server saying no. */
export function isOfflineError(error: unknown): boolean {
  return isApiError(error) ? error.offline : false;
}

/** Any thrown value, shaped as an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;
  if (error instanceof Error) {
    return new ApiError({ code: "UNKNOWN", message: error.message || "Something went wrong.", kind: "client" });
  }
  return new ApiError({ code: "UNKNOWN", message: "Something went wrong.", kind: "client" });
}

/** Short, human message for forms and notices. */
export function apiErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (isApiError(error)) {
    if (error.issues && error.issues.length > 0) {
      return error.issues[0]!.message;
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Turn the backend's `{error, message, issues?, details?}` payload (or a
 * plain-text proxy error page) into an ApiError.
 */
export function apiErrorFromPayload(status: number, payload: unknown): ApiError {
  if (payload && typeof payload === "object") {
    const body = payload as Record<string, unknown>;
    const code = typeof body.error === "string" && body.error ? body.error : `HTTP_${status}`;
    const message =
      typeof body.message === "string" && body.message
        ? body.message
        : typeof body.error === "string" && body.error
          ? body.error
          : `Request failed (${status})`;
    const issues = Array.isArray(body.issues)
      ? body.issues.map((issue) => {
          const raw = (issue ?? {}) as { path?: unknown; message?: unknown };
          return {
            path: Array.isArray(raw.path) ? raw.path.join(".") : typeof raw.path === "string" ? raw.path : "",
            message: typeof raw.message === "string" ? raw.message : "Invalid value",
          };
        })
      : undefined;
    return new ApiError({ code, message, status, kind: kindForStatus(status), issues, details: body.details });
  }
  const textMessage = typeof payload === "string" && payload.trim() ? payload.trim().slice(0, 200) : `Request failed (${status})`;
  return new ApiError({ code: `HTTP_${status}`, message: textMessage, status, kind: kindForStatus(status) });
}

/** Zod issues → the small ApiIssue shape used by forms. */
export function issuesFromZod(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): ApiIssue[] {
  return issues.map((issue) => ({
    path: issue.path.map((part) => String(part)).join("."),
    message: issue.message,
  }));
}
