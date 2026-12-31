"use client";

// Connection provider: turns the connection reducer into React state.
//
// It listens to:
//   - the shared connection event bus (TanStack Query retries + outcomes),
//   - the browser's online/offline events,
//   - manual retries from "Try again" buttons.
//
// Flow: online -> a request fails with a connection error -> up to 3 retries
// (phase "reconnecting", pill shows "Reconnecting… retry n of 3") -> still
// failing -> "offline". Any success flips back to "online".

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { pingBackend } from "@/api/client";
import {
  connectionLabel,
  connectionReducer,
  initialConnectionState,
  subscribeConnectionEvents,
  type ConnectionState,
} from "@/api/connection";
import { toApiError } from "@/api/errors";

export interface ConnectionContextValue extends ConnectionState {
  /** phase === "online" */
  online: boolean;
  /** Short pill label: Online / Reconnecting… retry n of 3 / Offline */
  label: string;
  /** Probe the backend now and refresh failed queries if it answers. */
  retry: () => Promise<void>;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

function browserIsOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export interface ConnectionProviderProps {
  children: ReactNode;
  /** Tests: start from a fixed phase instead of the browser hint. */
  initialPhase?: ConnectionState["phase"];
  /** Tests: replace the backend probe. */
  probe?: () => Promise<void>;
  /** Tests: bypass the QueryClient lookup. */
  client?: QueryClient;
}

export function ConnectionProvider({ children, initialPhase, probe, client }: ConnectionProviderProps) {
  const queryClient = useQueryClient();
  const activeClient = client ?? queryClient;

  const [state, dispatch] = useReducer(
    connectionReducer,
    initialConnectionState,
    (base): ConnectionState => {
      if (initialPhase === "offline") return { ...base, phase: "offline", lastError: "This device is offline." };
      if (initialPhase === "reconnecting") return { ...base, phase: "reconnecting" };
      if (initialPhase === "online") return base;
      return browserIsOffline()
        ? { ...base, phase: "offline", lastError: "This device is offline." }
        : base;
    },
  );

  // Feed TanStack Query retry/outcome events into the reducer.
  useEffect(() => subscribeConnectionEvents(dispatch), []);

  // Browser connectivity hints.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOffline = () => dispatch({ type: "browser_offline" });
    const onOnline = () => dispatch({ type: "browser_online" });
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  const retry = useCallback(async () => {
    dispatch({ type: "manual_retry" });
    try {
      await (probe ?? pingBackend)();
      dispatch({ type: "request_succeeded", at: new Date().toISOString() });
      // Pull fresh copies of everything that failed while we were offline.
      await activeClient.refetchQueries({ queryKey: ["api"], type: "active" });
    } catch (error) {
      const apiError = toApiError(error);
      dispatch({ type: "request_failed", offline: true, message: apiError.message });
    }
  }, [activeClient, probe]);

  // When the browser comes back online, probe right away.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => {
      void retry();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retry]);

  const value = useMemo<ConnectionContextValue>(
    () => ({
      ...state,
      online: state.phase === "online",
      label: connectionLabel(state),
      retry,
    }),
    [state, retry],
  );

  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>;
}

export function useConnection(): ConnectionContextValue {
  const context = useContext(ConnectionContext);
  if (!context) {
    throw new Error("useConnection must be used inside <ConnectionProvider> (mounted by AppProviders).");
  }
  return context;
}
