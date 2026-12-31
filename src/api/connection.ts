// Connection state machine: online → reconnecting (up to 3 retries) → offline.
//
// Requests retry 3 times when the network is unreachable. Each scheduled retry
// emits `request_retrying`, so the UI can show a reconnecting pill. Once the
// retries are exhausted the query errors and `request_failed` moves the app to
// offline. Any successful request (or manual retry) brings it back online.

import { isOfflineError } from "./errors";

export const MAX_CONNECT_RETRIES = 3;

export type ConnectionPhase = "online" | "reconnecting" | "offline";

export interface ConnectionState {
  phase: ConnectionPhase;
  /** Which retry we are on (1..maxRetries while reconnecting). */
  attempts: number;
  maxRetries: number;
  lastError: string | null;
  lastOnlineAt: string | null;
}

export const initialConnectionState: ConnectionState = {
  phase: "online",
  attempts: 0,
  maxRetries: MAX_CONNECT_RETRIES,
  lastError: null,
  lastOnlineAt: null,
};

export type ConnectionEvent =
  | { type: "request_retrying"; attempt: number; message?: string }
  | { type: "request_failed"; offline: boolean; message?: string }
  | { type: "request_succeeded"; at?: string }
  | { type: "browser_offline"; message?: string }
  | { type: "browser_online" }
  | { type: "manual_retry" }
  | { type: "reset" };

/**
 * Should TanStack Query retry this failure? Only connection failures are
 * retried, and only 3 times: failureCount is 0 on the first failure, so
 * failureCount < 3 schedules retries 1, 2 and 3.
 */
export function shouldRetryApi(failureCount: number, error: unknown): boolean {
  return isOfflineError(error) && failureCount < MAX_CONNECT_RETRIES;
}

export function connectionReducer(state: ConnectionState, event: ConnectionEvent): ConnectionState {
  switch (event.type) {
    case "request_retrying": {
      const attempts = Math.max(1, Math.min(event.attempt, state.maxRetries));
      return {
        ...state,
        phase: state.phase === "offline" ? "offline" : "reconnecting",
        attempts,
        lastError: event.message ?? state.lastError,
      };
    }
    case "request_failed": {
      if (!event.offline) return state; // The server answered; we are still connected.
      return {
        ...state,
        phase: "offline",
        lastError: event.message ?? state.lastError,
      };
    }
    case "request_succeeded": {
      if (state.phase === "online" && state.attempts === 0 && state.lastError === null && state.lastOnlineAt) {
        return state;
      }
      return {
        ...state,
        phase: "online",
        attempts: 0,
        lastError: null,
        lastOnlineAt: event.at ?? new Date().toISOString(),
      };
    }
    case "browser_offline": {
      return {
        ...state,
        phase: "offline",
        attempts: state.maxRetries,
        lastError: event.message ?? "This device is offline.",
      };
    }
    case "browser_online": {
      if (state.phase === "online") return state;
      return { ...state, phase: "reconnecting", attempts: 0, lastError: null };
    }
    case "manual_retry": {
      return { ...state, phase: "reconnecting", attempts: 0, lastError: null };
    }
    case "reset":
      return initialConnectionState;
    default:
      return state;
  }
}

/** True when the app is offline or still trying to reconnect. */
export function isConnectionDegraded(state: Pick<ConnectionState, "phase">): boolean {
  return state.phase !== "online";
}

/** Short label for the reconnecting / offline pill. */
export function connectionLabel(state: Pick<ConnectionState, "phase" | "attempts" | "maxRetries">): string {
  if (state.phase === "online") return "Online";
  if (state.phase === "offline") return "Offline";
  if (state.attempts > 0) return `Reconnecting… retry ${state.attempts} of ${state.maxRetries}`;
  return "Reconnecting…";
}

// ------------------------------------------------------------------ tiny event bus
// The QueryClient (module scope, created before React renders) reports retry and
// outcome events here; the ConnectionProvider subscribes and feeds the reducer.

type ConnectionListener = (event: ConnectionEvent) => void;
const listeners = new Set<ConnectionListener>();

export function emitConnectionEvent(event: ConnectionEvent): void {
  for (const listener of listeners) listener(event);
}

export function subscribeConnectionEvents(listener: ConnectionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
