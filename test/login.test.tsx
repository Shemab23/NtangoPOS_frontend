import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/components/providers";
import {
  LoginScreen,
  LoginScreen_Loading,
  LoginScreen_Offline,
  safeNextPath,
} from "@/components/login/login-screen";
import { loginContent, passwordRule } from "@/data/login";
import { SESSION_STORAGE_KEY, type SessionClaims } from "@/lib/session-token";
import {
  TILL_STORAGE_KEY,
  readStoredSession,
  readTillDevice,
  sessionUserFromLogin,
  type MinimalStorage,
  type TillDevice,
} from "@/state/session";
import { IDS } from "./fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makeToken(overrides: Partial<SessionClaims> = {}): string {
  const payload: SessionClaims = {
    tenantId: IDS.tenant,
    userId: IDS.cashier,
    role: "owner",
    branchId: null,
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

function memoryStorage(seed: Record<string, string> = {}): MinimalStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

const tillDevice: TillDevice = {
  tenantSlug: "anme-trading-demo",
  branchId: IDS.branchDowntown,
  branchName: "Downtown HQ",
  userId: IDS.cashier,
  userName: "Aline Uwase",
};

function renderLogin(node: React.ReactNode, storage: MinimalStorage | null = null, token: string | null = null): string {
  return renderToStaticMarkup(
    <AppProviders initialSession={token ? { token, user: null } : null} storage={storage}>
      {node}
    </AppProviders>,
  );
}

describe("safeNextPath", () => {
  it("allows only in-app relative destinations", () => {
    expect(safeNextPath("/owner?tab=plan")).toBe("/owner?tab=plan");
    expect(safeNextPath("/pay/abc")).toBe("/pay/abc");
    expect(safeNextPath(encodeURIComponent("/receipt/abc"))).toBe("/receipt/abc");
  });

  it("rejects external, protocol-relative, login-loop and malformed values", () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath("https://evil.example/steal")).toBeNull();
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath("/login?next=/dashboard")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("%E0%A4%A")).toBeNull();
  });
});

describe("password rule", () => {
  it("asks for 10+ characters with upper, lower and a digit", () => {
    expect(passwordRule.minLength).toBe(10);
    expect(passwordRule.pattern.test("Short1aB")).toBe(false);
    expect(passwordRule.pattern.test("alllowercase1")).toBe(false);
    expect(passwordRule.pattern.test("ALLUPPERCASE1")).toBe(false);
    expect(passwordRule.pattern.test("NoDigitsHereAtAll")).toBe(false);
    expect(passwordRule.pattern.test("GoodPassw0rd")).toBe(true);
  });

  it("asks for a 4 to 6 digit PIN", () => {
    expect(passwordRule.pinPattern.test("1234")).toBe(true);
    expect(passwordRule.pinPattern.test("123456")).toBe(true);
    expect(passwordRule.pinPattern.test("123")).toBe(false);
    expect(passwordRule.pinPattern.test("1234567")).toBe(false);
    expect(passwordRule.pinPattern.test("12ab")).toBe(false);
  });
});

describe("login screen", () => {
  it("defaults to the owner tab with the business picker, email and password fields", () => {
    const html = renderLogin(<LoginScreen />);
    expect(html).toContain(loginContent.title);
    expect(html).toContain("Owner / Admin");
    expect(html).toContain("Start to work");
    expect(html).toContain(loginContent.owner.title);
    expect(html).toContain(loginContent.owner.description);
    expect(html).toContain(loginContent.owner.emailLabel);
    expect(html).toContain(loginContent.owner.passwordLabel);
    expect(html).toContain(loginContent.owner.submitLabel);
    expect(html).toContain(loginContent.footNote);
    expect(html).toContain('href="/#contact"');
    expect(html).toContain(loginContent.backHome);
    // The shared business picker is the first step of sign-in.
    expect(html).toContain(loginContent.business.loading);
    expect(html).toMatch(/id="login-tab-owner"[^>]*aria-selected="true"/);
    expect(html).not.toContain(loginContent.owner.noBusiness);
    expect(html).not.toContain(loginContent.cashier.description);
  });

  it("asks staff for only their PIN when no till is bound to this browser", () => {
    const html = renderLogin(<LoginScreen initialTab="cashier" />);
    expect(html).toContain(loginContent.cashier.title);
    expect(html).toContain(loginContent.cashier.description);
    expect(html).toContain(`id="cashier-pin-manual"`);
    expect(html).toContain(loginContent.cashier.pinLabel);
    expect(html).toContain(loginContent.cashier.pinHelp);
    expect(html).toContain(loginContent.cashier.submitLabel);
    expect(html).toMatch(/id="login-tab-cashier"[^>]*aria-selected="true"/);
    // Only the PIN is asked for — never a shop code, branch ID or cashier ID.
    expect(html).not.toContain(`id="cashier-shop"`);
    expect(html).not.toContain(`id="cashier-branch"`);
    expect(html).not.toContain(`id="cashier-user"`);
    expect(html).not.toContain(loginContent.cashier.deviceTitle);
    expect(html).not.toContain("Use this till (");
  });

  it("shows only the PIN field when an owner bound a till to this browser", () => {
    const storage = memoryStorage({ [TILL_STORAGE_KEY]: JSON.stringify(tillDevice) });
    const html = renderLogin(<LoginScreen initialTab="cashier" />, storage);
    expect(html).toContain(loginContent.cashier.deviceTitle);
    expect(html).toContain("Downtown HQ");
    expect(html).toContain("Aline Uwase · anme-trading-demo");
    expect(html).toContain(loginContent.cashier.pinLabel);
    expect(html).toContain(loginContent.cashier.submitLabel);
    expect(html).toContain(loginContent.cashier.changeDevice);
    expect(html).toContain(`id="cashier-pin"`);
    // The shared business picker is still the first step for the staff tab.
    expect(html).toContain(loginContent.business.loading);
    // The manual PIN form is hidden while the bound till is active.
    expect(html).not.toContain(`id="cashier-pin-manual"`);
    expect(html).not.toContain(`id="cashier-shop"`);
    expect(html).not.toContain(`id="cashier-branch"`);
    expect(html).not.toContain(`id="cashier-user"`);
  });

  it("can switch a bound till back to picking the business and PIN manually", () => {
    const storage = memoryStorage({ [TILL_STORAGE_KEY]: JSON.stringify(tillDevice) });
    const html = renderLogin(<LoginScreen initialTab="cashier" initialManual />, storage);
    expect(html).toContain(loginContent.cashier.pinHelp);
    expect(html).toContain(`id="cashier-pin-manual"`);
    expect(html).not.toContain(`id="cashier-shop"`);
    expect(html).not.toContain(`id="cashier-branch"`);
    expect(html).not.toContain(`id="cashier-user"`);
    expect(html).toContain("Use this till (Downtown HQ · Aline Uwase)");
  });

  it("skips the form for an already signed-in session (about to be redirected)", () => {
    const html = renderLogin(<LoginScreen />, null, makeToken());
    expect(html).toContain("Opening your workspace");
    expect(html).not.toContain(loginContent.owner.title);
  });

  it("still shows the form when the saved session still has to change its password", () => {
    const html = renderLogin(<LoginScreen />, null, makeToken({ mustChangePassword: true }));
    expect(html).toContain(loginContent.owner.title);
  });

  it("has a whole-page loading skeleton", () => {
    const html = renderToStaticMarkup(<LoginScreen_Loading />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading login");
    expect(html).toContain("skeleton");
  });
});

describe("login offline panel", () => {
  it("explains that signing in needs a connection once", () => {
    const html = renderToStaticMarkup(<LoginScreen_Offline />);
    expect(html).toContain(loginContent.offline.title);
    expect(html).toContain(loginContent.offline.body);
    expect(html).not.toContain(loginContent.offline.cachedSessionAction);
    expect(html).not.toContain(loginContent.offline.retry);
  });

  it("offers the saved session and a retry when handlers are given", () => {
    const html = renderToStaticMarkup(
      <LoginScreen_Offline canContinue onContinue={() => undefined} onRetry={() => undefined} />,
    );
    expect(html).toContain(loginContent.offline.cachedSessionAction);
    expect(html).toContain(loginContent.offline.retry);
  });
});

describe("session storage helpers", () => {
  const user = {
    id: IDS.cashier,
    name: "Aline Uwase",
    email: null,
    role: "cashier" as const,
    branchId: IDS.branchDowntown,
    tenantName: "ANME Trading Group (Demo)",
    tenantSlug: "anme-trading-demo",
    tenantLogoUrl: null,
    tenantKind: null,
    branchName: "Downtown HQ",
  };

  it("reads back a valid stored session with claims from the token", () => {
    const token = makeToken({ role: "cashier", branchId: IDS.branchDowntown });
    const storage = memoryStorage({ [SESSION_STORAGE_KEY]: JSON.stringify({ token, user }) });
    const { snapshot, stored } = readStoredSession(storage);
    expect(snapshot.status).toBe("authenticated");
    expect(snapshot.claims).toMatchObject({ role: "cashier", branchId: IDS.branchDowntown, userId: IDS.cashier });
    expect(snapshot.user).toEqual(user);
    expect(stored).toEqual({ token, user });
  });

  it("drops an expired session and flags it as expired", () => {
    const expiredToken = makeToken({ exp: Math.floor(Date.now() / 1000) - 10 });
    const storage = memoryStorage({ [SESSION_STORAGE_KEY]: JSON.stringify({ token: expiredToken, user }) });
    const { snapshot, stored } = readStoredSession(storage);
    expect(snapshot).toMatchObject({ status: "anonymous", expired: true });
    expect(stored).toBeNull();
    expect(storage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it("drops corrupt stored sessions and handles missing storage", () => {
    const corrupt = memoryStorage({ [SESSION_STORAGE_KEY]: "{oops" });
    expect(readStoredSession(corrupt).snapshot).toMatchObject({ status: "anonymous", expired: false });
    expect(corrupt.getItem(SESSION_STORAGE_KEY)).toBeNull();
    const wrongShape = memoryStorage({ [SESSION_STORAGE_KEY]: JSON.stringify({ token: "nope" }) });
    expect(readStoredSession(wrongShape).snapshot.status).toBe("anonymous");
    expect(readStoredSession(null).snapshot.status).toBe("anonymous");
    expect(readStoredSession(memoryStorage()).snapshot.status).toBe("anonymous");
  });

  it("overrides the stored role/branch with the token's claims", () => {
    const token = makeToken({ role: "owner", branchId: null });
    const storage = memoryStorage({
      [SESSION_STORAGE_KEY]: JSON.stringify({ token, user: { ...user, role: "owner" } }),
    });
    const { snapshot } = readStoredSession(storage);
    // Stored user claimed cashier, the signed token says owner.
    expect(snapshot.user).toMatchObject({ role: "owner", branchId: null });
  });

  it("reads a valid till device and ignores malformed ones", () => {
    const storage = memoryStorage({ [TILL_STORAGE_KEY]: JSON.stringify(tillDevice) });
    expect(readTillDevice(storage)).toEqual(tillDevice);
    expect(readTillDevice(memoryStorage({ [TILL_STORAGE_KEY]: "{}" }))).toBeNull();
    expect(readTillDevice(memoryStorage({ [TILL_STORAGE_KEY]: "not json" }))).toBeNull();
    expect(readTillDevice(null)).toBeNull();
  });

  it("builds an owner SessionUser from a login response", () => {
    expect(sessionUserFromLogin({ id: IDS.cashier, name: "Jean Claude", email: "owner@anme-demo.rw" })).toEqual({
      id: IDS.cashier,
      name: "Jean Claude",
      email: "owner@anme-demo.rw",
      role: "owner",
      branchId: null,
      tenantName: null,
      tenantSlug: null,
      tenantLogoUrl: null,
      tenantKind: null,
      branchName: null,
    });
  });

  it("keeps the tenant name, kind and R2 logo on the session user", () => {
    expect(
      sessionUserFromLogin({
        id: IDS.cashier,
        name: "Jean Claude",
        email: "owner@anme-demo.rw",
        role: "owner",
        tenantName: "ANME Trading Group",
        tenantSlug: "anme-trading",
        tenantLogoUrl: "https://cdn.example.test/anme.webp",
        tenantKind: "grocery",
      }),
    ).toMatchObject({
      tenantName: "ANME Trading Group",
      tenantSlug: "anme-trading",
      tenantLogoUrl: "https://cdn.example.test/anme.webp",
      tenantKind: "grocery",
    });
  });
});
