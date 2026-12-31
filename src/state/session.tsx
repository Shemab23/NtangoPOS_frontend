"use client";

// Session store: one place that knows who is signed in on this device.
//
// - The token is a three-part claims token (see src/lib/session-token.ts);
//   claims are decoded for routing hints, and the API still verifies them.
// - The session is mirrored to localStorage (ntangopos.session.v1) and to the
//   ntangopos_session cookie so the Next proxy (src/proxy.ts) can guard routes
//   before a page is ever served.
// - The till's saved branch + cashier ("cashier sign-in on this till") lives
//   next to it under ntangopos.till.v1 and is readable without a session.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { setApiToken } from "@/api/client";
import {
  isSessionExpired,
  SESSION_COOKIE,
  SESSION_STORAGE_KEY,
  decodeSessionToken,
  type SessionClaims,
  type SessionRole,
} from "@/lib/session-token";

export const TILL_STORAGE_KEY = "ntangopos.till.v1";

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
  role: SessionRole;
  branchId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  branchName: string | null;
}

export interface StoredSession {
  token: string;
  user: SessionUser | null;
}

/** Branch + cashier bound to this browser for PIN-only cashier sign-in. */
export interface TillDevice {
  tenantSlug: string;
  branchId: string;
  branchName: string;
  userId: string;
  userName: string;
}

export type SessionStatus = "loading" | "authenticated" | "anonymous";

export interface SessionSnapshot {
  status: SessionStatus;
  token: string | null;
  claims: SessionClaims | null;
  user: SessionUser | null;
  /** True when a stored token was found but had already expired. */
  expired: boolean;
}

export interface MinimalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SessionContextValue extends SessionSnapshot {
  role: SessionRole | null;
  /** True while the stored session is still being read (first render). */
  hydrated: boolean;
  /** Save a freshly issued token (owner, cashier, or after a password change). */
  saveSession: (session: StoredSession) => void;
  /** Replace the token + user after change-password without re-login. */
  refreshSession: (token: string, user?: Partial<SessionUser>) => void;
  /** Forget the session on this device (cookie, storage and in-memory token). */
  signOut: () => void;
  /** Branch + cashier bound to this till, if a manager set one up. */
  tillDevice: TillDevice | null;
  saveTillDevice: (device: TillDevice | null) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function defaultStorage(): MinimalStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function writeCookie(token: string, expSeconds: number): void {
  if (typeof document === "undefined") return;
  const maxAge = Math.max(0, expSeconds - Math.floor(Date.now() / 1000));
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

function clearCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function readStoredSession(
  storage: MinimalStorage | null,
  now: number = Date.now(),
): { snapshot: SessionSnapshot; stored: StoredSession | null } {
  const anonymous: SessionSnapshot = { status: "anonymous", token: null, claims: null, user: null, expired: false };
  if (!storage) return { snapshot: anonymous, stored: null };

  let raw: string | null = null;
  try {
    raw = storage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return { snapshot: anonymous, stored: null };
  }
  if (!raw) return { snapshot: anonymous, stored: null };

  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    const token = typeof parsed.token === "string" ? parsed.token : null;
    const claims = decodeSessionToken(token);
    if (!token || !claims) {
      storage.removeItem(SESSION_STORAGE_KEY);
      return { snapshot: anonymous, stored: null };
    }
    if (isSessionExpired(claims, now)) {
      storage.removeItem(SESSION_STORAGE_KEY);
      return { snapshot: { ...anonymous, expired: true }, stored: null };
    }
    const rawUser = (parsed.user ?? null) as Partial<SessionUser> | null;
    const user: SessionUser | null =
      rawUser && typeof rawUser.name === "string"
        ? {
            id: typeof rawUser.id === "string" ? rawUser.id : claims.userId,
            name: rawUser.name,
            email: typeof rawUser.email === "string" ? rawUser.email : null,
            role: claims.role,
            branchId: claims.branchId,
            tenantName: typeof rawUser.tenantName === "string" ? rawUser.tenantName : null,
            tenantSlug: typeof rawUser.tenantSlug === "string" ? rawUser.tenantSlug : null,
            branchName: typeof rawUser.branchName === "string" ? rawUser.branchName : null,
          }
        : null;
    const stored: StoredSession = { token, user };
    return {
      snapshot: { status: "authenticated", token, claims, user, expired: false },
      stored,
    };
  } catch {
    try {
      storage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    return { snapshot: anonymous, stored: null };
  }
}

export function readTillDevice(storage: MinimalStorage | null): TillDevice | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(TILL_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<TillDevice>;
    if (
      typeof value.tenantSlug !== "string" ||
      typeof value.branchId !== "string" ||
      typeof value.userId !== "string" ||
      typeof value.userName !== "string"
    ) {
      return null;
    }
    return {
      tenantSlug: value.tenantSlug,
      branchId: value.branchId,
      branchName: typeof value.branchName === "string" ? value.branchName : "Branch",
      userId: value.userId,
      userName: value.userName,
    };
  } catch {
    return null;
  }
}

const LOADING_SNAPSHOT: SessionSnapshot = {
  status: "loading",
  token: null,
  claims: null,
  user: null,
  expired: false,
};

export interface SessionProviderProps {
  children: ReactNode;
  /** Test / SSR seed: skips reading localStorage and starts from this snapshot. */
  initial?: { token: string; user?: SessionUser | null } | null;
  /** Test storage override. Defaults to window.localStorage. */
  storage?: MinimalStorage | null;
  /** Test clock override. */
  now?: () => number;
}

export function SessionProvider({ children, initial, storage, now }: SessionProviderProps) {
  const seeded = initial !== undefined;
  // Lazy initial state: the seed (tests / SSR only) is read once at mount, and
  // an already-expired seed token is refused just like a stored one.
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(() => {
    if (!seeded) return LOADING_SNAPSHOT;
    if (!initial) return { status: "anonymous", token: null, claims: null, user: null, expired: false };
    const claims = decodeSessionToken(initial.token);
    if (!claims) return { status: "anonymous", token: null, claims: null, user: null, expired: false };
    if (isSessionExpired(claims, now ? now() : Date.now())) {
      return { status: "anonymous", token: null, claims: null, user: null, expired: true };
    }
    return {
      status: "authenticated",
      token: initial.token,
      claims,
      user: initial.user ?? null,
      expired: false,
    };
  });
  const [tillDevice, setTillDevice] = useState<TillDevice | null>(() =>
    seeded ? readTillDevice(storage ?? null) : null,
  );

  const store = useMemo<MinimalStorage | null>(
    () => (storage !== undefined ? storage : defaultStorage()),
    [storage],
  );
  const storageRef = useRef(store);
  const nowRef = useRef(now);
  useEffect(() => {
    storageRef.current = store;
    nowRef.current = now;
  }, [store, now]);

  // Hydrate once on the client (skipped when seeded for tests / SSR).
  useEffect(() => {
    if (seeded) return;
    const current = storageRef.current;
    const { snapshot: restored, stored } = readStoredSession(current, nowRef.current?.());
    if (restored.status === "authenticated" && restored.claims && stored) {
      setApiToken(stored.token);
      writeCookie(stored.token, restored.claims.exp);
    } else if (restored.expired) {
      clearCookie();
    }
    setSnapshot(restored);
    setTillDevice(readTillDevice(current));
  }, [seeded]);

  // Keep the API bearer token and cookie in sync with the snapshot.
  useEffect(() => {
    if (snapshot.status === "authenticated" && snapshot.token && snapshot.claims) {
      setApiToken(snapshot.token);
    } else if (snapshot.status === "anonymous") {
      setApiToken(null);
    }
  }, [snapshot]);

  const persist = useCallback((next: StoredSession | null) => {
    const current = storageRef.current;
    if (!current) return;
    try {
      if (next) current.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      else current.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Private mode / quota: the in-memory session still works for this tab.
    }
  }, []);

  const saveSession = useCallback(
    (session: StoredSession) => {
      const claims = decodeSessionToken(session.token);
      if (!claims) {
        setSnapshot({ status: "anonymous", token: null, claims: null, user: null, expired: false });
        return;
      }
      const user: SessionUser | null = session.user
        ? { ...session.user, role: claims.role, branchId: claims.branchId }
        : null;
      const next: SessionSnapshot = {
        status: "authenticated",
        token: session.token,
        claims,
        user,
        expired: false,
      };
      setSnapshot(next);
      setApiToken(session.token);
      writeCookie(session.token, claims.exp);
      persist({ token: session.token, user });
    },
    [persist],
  );

  const refreshSession = useCallback((token: string, user?: Partial<SessionUser>) => {
    const claims = decodeSessionToken(token);
    if (!claims) return;
    setSnapshot((previous) => {
      const nextUser = previous.user ? { ...previous.user, ...user, role: claims.role, branchId: claims.branchId } : null;
      const next: SessionSnapshot = {
        status: "authenticated",
        token,
        claims,
        user: nextUser,
        expired: false,
      };
      persist({ token, user: nextUser });
      writeCookie(token, claims.exp);
      return next;
    });
  }, [persist]);

  const signOut = useCallback(() => {
    setSnapshot({ status: "anonymous", token: null, claims: null, user: null, expired: false });
    setApiToken(null);
    clearCookie();
    persist(null);
  }, [persist]);

  const saveTillDevice = useCallback((device: TillDevice | null) => {
    setTillDevice(device);
    const current = storageRef.current;
    if (!current) return;
    try {
      if (device) current.setItem(TILL_STORAGE_KEY, JSON.stringify(device));
      else current.removeItem(TILL_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      ...snapshot,
      role: snapshot.claims?.role ?? null,
      hydrated: snapshot.status !== "loading",
      saveSession,
      refreshSession,
      signOut,
      tillDevice,
      saveTillDevice,
    }),
    [snapshot, saveSession, refreshSession, signOut, tillDevice, saveTillDevice],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside <SessionProvider> (mounted by AppProviders in src/app/layout.tsx).");
  }
  return context;
}

/**
 * Session when one is available, otherwise null. Legacy local-store screens
 * (the till, its status bar) and unit tests can render them without a provider.
 */
export function useOptionalSession(): SessionContextValue | null {
  return useContext(SessionContext);
}

/** Convenience: the signed-in user, or null. */
export function useCurrentUser(): SessionUser | null {
  return useSession().user;
}

/** Build the SessionUser from a login response + optional shop context. */
export function sessionUserFromLogin(input: {
  id: string;
  name: string;
  email?: string | null;
  tenantName?: string | null;
  tenantSlug?: string | null;
  branchName?: string | null;
}): SessionUser {
  return {
    id: input.id,
    name: input.name,
    email: input.email ?? null,
    role: "owner",
    branchId: null,
    tenantName: input.tenantName ?? null,
    tenantSlug: input.tenantSlug ?? null,
    branchName: input.branchName ?? null,
  };
}
