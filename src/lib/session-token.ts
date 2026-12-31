// Edge-safe helpers for the session token. No DOM, no React, no Node-only APIs:
// shared by the browser session store, the Next proxy (route guard) and tests.

export const SESSION_COOKIE = "ntangopos_session";
export const SESSION_STORAGE_KEY = "ntangopos.session.v1";

/** UI roles: the backend `owner` (and any future `manager`) is treated as the manager. */
export type SessionRole = "owner" | "cashier";

export interface SessionClaims {
  tenantId: string;
  userId: string;
  role: SessionRole;
  branchId: string | null;
  mustChangePassword?: boolean;
  exp: number;
}

function decodeBase64Url(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    // atob exists in browsers, edge runtimes and Node 16+.
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * Reads the payload of the token issued by the NtangoPOS API. This is a routing
 * hint only: the API verifies the signature on every request. We still reject
 * anything that does not look like a claims payload.
 */
export function decodeSessionToken(
  token: string | null | undefined,
): SessionClaims | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const json = decodeBase64Url(parts[1] ?? "");
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (typeof raw.tenantId !== "string" || typeof raw.userId !== "string")
      return null;
    if (typeof raw.exp !== "number") return null;
    const rawRole = raw.role;
    const role: SessionRole = rawRole === "cashier" ? "cashier" : "owner";
    return {
      tenantId: raw.tenantId,
      userId: raw.userId,
      role,
      branchId: typeof raw.branchId === "string" ? raw.branchId : null,
      mustChangePassword: raw.mustChangePassword === true ? true : undefined,
      exp: raw.exp,
    };
  } catch {
    return null;
  }
}

export function isSessionExpired(
  claims: Pick<SessionClaims, "exp">,
  now: number = Date.now(),
): boolean {
  return claims.exp * 1000 <= now;
}

/** True for owner/manager tokens (everything is visible). */
export function isManagerRole(role: string | null | undefined): boolean {
  return role !== "cashier";
}
/** 24-hour grace period after token expiry so an offline till can keep selling. */
export const OFFLINE_TILL_GRACE_MS = 24 * 60 * 60 * 1000;

export function isWithinOfflineTillGrace(
  claims: Pick<SessionClaims, "exp">,
  now: number = Date.now(),
  graceMs: number = OFFLINE_TILL_GRACE_MS,
): boolean {
  const expMs = claims.exp * 1000;
  return expMs <= now && now - expMs < graceMs;
}
