import { describe, expect, it } from "vitest";
import {
  ROLE_LABELS,
  allNavItems,
  canAccessOwnerDesk,
  isOwnerOnlyPath,
  isProtectedPath,
  navGroupsForRole,
  navItemsForRole,
  resolveRouteAccess,
} from "@/data/navigation";
import {
  SESSION_COOKIE,
  SESSION_STORAGE_KEY,
  decodeSessionToken,
  isManagerRole,
  isSessionExpired,
  type SessionClaims,
} from "@/lib/session-token";
import { IDS } from "./fixtures";

const NOW = Date.UTC(2026, 11, 31, 10, 0, 0);
const NOW_SECONDS = Math.floor(NOW / 1000);

function claims(overrides: Partial<SessionClaims> = {}): SessionClaims {
  return {
    tenantId: IDS.tenant,
    userId: IDS.cashier,
    role: "owner",
    branchId: null,
    exp: NOW_SECONDS + 3600,
    ...overrides,
  };
}

function makeToken(payload: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

describe("session token", () => {
  it("uses the agreed cookie and storage names", () => {
    expect(SESSION_COOKIE).toBe("ntangopos_session");
    expect(SESSION_STORAGE_KEY).toBe("ntangopos.session.v1");
  });

  it("decodes the claims payload of a three-part token", () => {
    const token = makeToken({
      tenantId: IDS.tenant,
      userId: IDS.cashier,
      role: "cashier",
      branchId: IDS.branchDowntown,
      exp: NOW_SECONDS + 60,
    });
    expect(decodeSessionToken(token)).toEqual({
      tenantId: IDS.tenant,
      userId: IDS.cashier,
      role: "cashier",
      branchId: IDS.branchDowntown,
      mustChangePassword: undefined,
      exp: NOW_SECONDS + 60,
    });
  });

  it("keeps mustChangePassword only when the token claim is true", () => {
    const base = { tenantId: IDS.tenant, userId: IDS.cashier, role: "owner", branchId: null, exp: NOW_SECONDS + 60 };
    expect(decodeSessionToken(makeToken({ ...base, mustChangePassword: true }))?.mustChangePassword).toBe(true);
    expect(decodeSessionToken(makeToken({ ...base, mustChangePassword: false }))?.mustChangePassword).toBeUndefined();
    expect(decodeSessionToken(makeToken(base))?.mustChangePassword).toBeUndefined();
  });

  it("treats owner and any unknown future role as the manager, cashier stays cashier", () => {
    const base = { tenantId: IDS.tenant, userId: IDS.cashier, exp: NOW_SECONDS + 60 };
    expect(decodeSessionToken(makeToken({ ...base, role: "owner" }))?.role).toBe("owner");
    expect(decodeSessionToken(makeToken({ ...base, role: "manager" }))?.role).toBe("owner");
    expect(decodeSessionToken(makeToken({ ...base, role: "cashier" }))?.role).toBe("cashier");
    expect(isManagerRole("owner")).toBe(true);
    expect(isManagerRole("manager")).toBe(true);
    expect(isManagerRole("cashier")).toBe(false);
  });

  it("rejects missing, malformed or incomplete tokens", () => {
    expect(decodeSessionToken(null)).toBeNull();
    expect(decodeSessionToken("")).toBeNull();
    expect(decodeSessionToken("only.two")).toBeNull();
    expect(decodeSessionToken("a.!!!notbase64!!!.c")).toBeNull();
    expect(decodeSessionToken(makeToken({ tenantId: IDS.tenant, exp: NOW_SECONDS }))).toBeNull();
    expect(decodeSessionToken(makeToken({ tenantId: IDS.tenant, userId: IDS.cashier }))).toBeNull();
  });

  it("knows when a session has expired", () => {
    expect(isSessionExpired({ exp: NOW_SECONDS }, NOW)).toBe(true);
    expect(isSessionExpired({ exp: NOW_SECONDS + 1 }, NOW)).toBe(false);
  });
});

describe("navigation by role", () => {
  it("gives the owner every section in two groups", () => {
    const ownerItems = navItemsForRole("owner");
    expect(ownerItems.map((item) => item.id)).toEqual([
      "dashboard",
      "till",
      "profile",
      "branches",
      "staff",
      "catalogue",
      "stock",
      "channels",
      "receipt",
      "reports",
      "plan",
    ]);
    expect(navGroupsForRole("owner").map((group) => group.id)).toEqual(["workspace", "manage"]);
    expect(ownerItems).toHaveLength(allNavItems.length);
  });

  it("limits a cashier to the workspace (dashboard + till) and never shows the owner desk", () => {
    const groups = navGroupsForRole("cashier");
    expect(groups.map((group) => group.id)).toEqual(["workspace"]);
    const items = navItemsForRole("cashier");
    expect(items.map((item) => item.href)).toEqual(["/dashboard", "/till"]);
    expect(items.some((item) => item.href.startsWith("/owner"))).toBe(false);
    expect(canAccessOwnerDesk("cashier")).toBe(false);
    expect(canAccessOwnerDesk("owner")).toBe(true);
  });

  it("labels the roles as Owner and Cashier", () => {
    expect(ROLE_LABELS).toEqual({ owner: "Owner", cashier: "Cashier" });
  });

  it("classifies owner-only and shared protected paths by full segment", () => {
    expect(isOwnerOnlyPath("/owner")).toBe(true);
    expect(isOwnerOnlyPath("/owner/")).toBe(true);
    expect(isOwnerOnlyPath("/owner-guide")).toBe(false);
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/till")).toBe(true);
    expect(isProtectedPath("/pay/abc")).toBe(true);
    expect(isProtectedPath("/receipt/abc")).toBe(true);
    expect(isProtectedPath("/till-notes")).toBe(false);
    expect(isProtectedPath("/partners")).toBe(false);
    expect(isProtectedPath("/")).toBe(false);
  });
});

describe("resolveRouteAccess", () => {
  const owner = claims({ role: "owner" });
  const cashier = claims({ role: "cashier", branchId: IDS.branchDowntown });

  it("lets anyone browse the public pages, including the partner directory", () => {
    for (const path of ["/", "/partners", "/partners/anme-trading-demo", "/partners/anything", "/some-unknown-page"]) {
      expect(resolveRouteAccess(path, null, NOW)).toEqual({ action: "allow" });
    }
  });

  it("sends signed-out visitors of protected pages to login with a next path", () => {
    for (const [path, next] of [
      ["/dashboard", "/dashboard"],
      ["/till", "/till"],
      ["/owner", "/owner"],
      ["/owner?tab=plan", "/owner"],
      ["/pay/sale-1", "/pay/sale-1"],
      ["/receipt/sale-1", "/receipt/sale-1"],
    ] as const) {
      expect(resolveRouteAccess(path, null, NOW)).toEqual({ action: "login", next });
    }
  });

  it("also requires login when the session has expired", () => {
    const expired = claims({ exp: NOW_SECONDS - 1 });
    expect(resolveRouteAccess("/dashboard", expired, NOW)).toEqual({ action: "login", next: "/dashboard" });
  });

  it("allows a signed-in owner into the workspace and owner desk", () => {
    for (const path of ["/dashboard", "/till", "/owner", "/owner?tab=staff", "/pay/abc", "/receipt/abc", "/partners"]) {
      expect(resolveRouteAccess(path, owner, NOW)).toEqual({ action: "allow" });
    }
  });

  it("allows a signed-in cashier only the shared workspace pages", () => {
    for (const path of ["/dashboard", "/till", "/pay/abc", "/receipt/abc"]) {
      expect(resolveRouteAccess(path, cashier, NOW)).toEqual({ action: "allow" });
    }
  });

  it("never serves the owner desk to a cashier — it redirects with a reason", () => {
    for (const path of ["/owner", "/owner/", "/owner?tab=plan"]) {
      expect(resolveRouteAccess(path, cashier, NOW)).toEqual({ action: "redirect", to: "/dashboard?denied=owner" });
    }
  });

  it("redirects a signed-in session away from /login", () => {
    expect(resolveRouteAccess("/login", owner, NOW)).toEqual({ action: "redirect", to: "/dashboard" });
    expect(resolveRouteAccess("/login", cashier, NOW)).toEqual({ action: "redirect", to: "/dashboard" });
  });

  it("keeps /login reachable while a forced password change is pending", () => {
    const pendingOwner = claims({ role: "owner", mustChangePassword: true });
    expect(resolveRouteAccess("/login", pendingOwner, NOW)).toEqual({ action: "allow" });
    // Any protected page bounces back to /login until the password is changed.
    expect(resolveRouteAccess("/dashboard", pendingOwner, NOW)).toEqual({ action: "redirect", to: "/login" });
    expect(resolveRouteAccess("/owner?tab=plan", pendingOwner, NOW)).toEqual({ action: "redirect", to: "/login" });
    expect(resolveRouteAccess("/till", pendingOwner, NOW)).toEqual({ action: "redirect", to: "/login" });
    // Public pages stay public.
    expect(resolveRouteAccess("/", pendingOwner, NOW)).toEqual({ action: "allow" });
    expect(resolveRouteAccess("/partners", pendingOwner, NOW)).toEqual({ action: "allow" });
  });

  it("normalises trailing slashes before matching", () => {
    expect(resolveRouteAccess("/dashboard/", null, NOW)).toEqual({ action: "login", next: "/dashboard" });
    expect(resolveRouteAccess("/owner/", cashier, NOW)).toEqual({ action: "redirect", to: "/dashboard?denied=owner" });
  });
});
