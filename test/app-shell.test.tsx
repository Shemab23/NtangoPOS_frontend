// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell, AppShell_Loading, AppShell_Offline } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers";
import type { SessionClaims } from "@/lib/session-token";
import type { SessionUser } from "@/state/session";
import { IDS } from "./fixtures";

const nav = vi.hoisted(() => ({
  pathname: "/dashboard",
  params: new URLSearchParams(""),
  replacements: [] as string[],
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.params,
  useRouter: () => ({
    replace: (href: string) => nav.replacements.push(href),
    push: (href: string) => nav.replacements.push(href),
    refresh: vi.fn(),
    back: vi.fn(),
  }),
}));

// React only flushes effects inside act() in a DOM test environment when this flag is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  nav.pathname = "/dashboard";
  nav.params = new URLSearchParams("");
  nav.replacements = [];
});

/** href values of every link marked aria-current="page" (attribute order independent). */
function activeHrefs(html: string): (string | undefined)[] {
  return [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map(
    (match) => /href="([^"]+)"/.exec(match[0])?.[1],
  );
}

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

const ownerUser: SessionUser = {
  id: IDS.cashier,
  name: "Jean Claude",
  email: "owner@anme-demo.rw",
  role: "owner",
  branchId: null,
  tenantName: "ANME Trading Group (Demo)",
  tenantSlug: "anme-trading-demo",
  branchName: null,
};

const cashierUser: SessionUser = {
  id: IDS.cashier,
  name: "Aline Uwase",
  email: null,
  role: "cashier",
  branchId: IDS.branchDowntown,
  tenantName: "ANME Trading Group (Demo)",
  tenantSlug: "anme-trading-demo",
  branchName: "Downtown HQ",
};

function renderShell({
  token,
  user,
  pathname = "/dashboard",
  tab = "",
  offline = false,
}: {
  token: string;
  user: SessionUser;
  pathname?: string;
  tab?: string;
  offline?: boolean;
}): string {
  nav.pathname = pathname;
  nav.params = new URLSearchParams(tab ? `tab=${tab}` : "");
  const shell = offline ? AppShell_Offline : AppShell;
  const Shell = shell;
  return renderToStaticMarkup(
    <AppProviders initialSession={{ token, user }} storage={null}>
      <Shell>
        <div data-testid="page">CHILDREN-MARKER</div>
      </Shell>
    </AppProviders>,
  );
}

describe("AppShell navigation by role", () => {
  it("gives an owner the full sidebar, top rail, identity chip and logout", () => {
    const html = renderShell({ token: makeToken({ role: "owner" }), user: ownerUser, pathname: "/dashboard" });
    expect(html).toContain("CHILDREN-MARKER");
    // Three responsive layouts exist in the markup: sidebar (lg), top rail (md) and the hamburger for phones.
    expect(html).toContain('aria-label="Main navigation"');
    expect(html).toContain('aria-label="Section navigation"');
    expect(html).toContain('aria-label="Open menu"');
    expect(html).toContain('aria-controls="app-mobile-drawer"');
    // Owner sees the dashboard, till and every shop-desk tab, profile first.
    for (const href of [
      "/dashboard",
      "/till",
      "/owner?tab=profile",
      "/owner?tab=branches",
      "/owner?tab=staff",
      "/owner?tab=catalogue",
      "/owner?tab=stock",
      "/owner?tab=channels",
      "/owner?tab=receipt",
      "/owner?tab=reports",
      "/owner?tab=plan",
    ]) {
      expect(html).toContain(`href="${href.replace(/&/g, "&amp;")}"`);
    }
    expect(html).toContain("Workspace");
    expect(html).toContain("Shop desk");
    // The identity chip shows the owner name, the Owner role label and the shop name,
    // and links to the business profile so the logo/settings can be edited from anywhere.
    expect(html).toContain("Jean Claude");
    expect(html).toContain(">Owner<");
    expect(html).toContain("· ANME Trading Group (Demo)");
    expect(html).toContain('title="Open business profile settings"');
    expect(html).not.toContain("Manager");
    // The sidebar ends with Logout only.
    expect(html).toContain("Logout");
    expect(html).not.toContain("Sign out");
    // The current page is highlighted in the sidebar and the top rail.
    const active = activeHrefs(html);
    expect(active.filter((href) => href === "/dashboard")).toHaveLength(2);
  });

  it("highlights the owner tab from ?tab= on the owner desk", async () => {
    // The tab comes from useSearchParams via an effect, so mount the shell for real.
    nav.pathname = "/owner";
    nav.params = new URLSearchParams("tab=plan");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          <AppProviders initialSession={{ token: makeToken({ role: "owner" }), user: ownerUser }} storage={null}>
            <AppShell>
              <div data-testid="page">CHILDREN-MARKER</div>
            </AppShell>
          </AppProviders>,
        );
      });
      expect(container.innerHTML).toContain("CHILDREN-MARKER");
      const active = [...container.querySelectorAll('a[aria-current="page"]')].map((link) =>
        link.getAttribute("href"),
      );
      expect(active.filter((href) => href === "/owner?tab=plan")).toHaveLength(2);
      expect(active.some((href) => href === "/owner?tab=branches")).toBe(false);
      expect(active.some((href) => href === "/owner?tab=profile")).toBe(false);
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it("defaults the owner desk to the business profile tab when ?tab= is missing", async () => {
    nav.pathname = "/owner";
    nav.params = new URLSearchParams("");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          <AppProviders initialSession={{ token: makeToken({ role: "owner" }), user: ownerUser }} storage={null}>
            <AppShell>
              <div data-testid="page">CHILDREN-MARKER</div>
            </AppShell>
          </AppProviders>,
        );
      });
      const active = [...container.querySelectorAll('a[aria-current="page"]')].map((link) =>
        link.getAttribute("href"),
      );
      expect(active.filter((href) => href === "/owner?tab=profile")).toHaveLength(2);
      expect(active.some((href) => href === "/owner?tab=branches")).toBe(false);
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it("limits a cashier to Dashboard and Till and hides every owner-desk link", () => {
    const html = renderShell({
      token: makeToken({ role: "cashier", branchId: IDS.branchDowntown }),
      user: cashierUser,
      pathname: "/dashboard",
    });
    expect(html).toContain("CHILDREN-MARKER");
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('href="/till"');
    expect(html).toContain("Aline Uwase");
    expect(html).toContain(">Cashier<");
    expect(html).toContain("· ANME Trading Group (Demo)");
    expect(html).toContain("Workspace");
    expect(html).toContain("Logout");
    expect(html).not.toContain("Shop desk");
    expect(html).not.toContain("/owner");
    expect(html).not.toContain("Branches");
    expect(html).not.toContain("Staff &amp; PINs");
    expect(html).not.toContain("Catalogue");
    expect(html).not.toContain("USSD channels");
    expect(html).not.toContain("Reports");
  });

  it("never renders owner-desk children for a cashier even if one is mounted directly", () => {
    const html = renderShell({
      token: makeToken({ role: "cashier", branchId: IDS.branchDowntown }),
      user: cashierUser,
      pathname: "/owner",
      tab: "plan",
    });
    expect(html).not.toContain("CHILDREN-MARKER");
    expect(html).toContain("Checking your session");
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("Main navigation");
  });
});

describe("AppShell session guard", () => {
  it("shows the skeleton instead of children when signed out", () => {
    const html = renderToStaticMarkup(
      <AppProviders initialSession={null} storage={null}>
        <AppShell>
          <div>SECRET</div>
        </AppShell>
      </AppProviders>,
    );
    expect(html).not.toContain("SECRET");
    expect(html).toContain("Checking your session");
  });

  it("shows the skeleton while a forced password change is pending", () => {
    const html = renderShell({
      token: makeToken({ role: "owner", mustChangePassword: true }),
      user: ownerUser,
      pathname: "/dashboard",
    });
    expect(html).not.toContain("CHILDREN-MARKER");
    expect(html).toContain("Checking your session");
  });

  it("shows the skeleton for an expired token", () => {
    const html = renderShell({
      token: makeToken({ role: "owner", exp: Math.floor(Date.now() / 1000) - 60 }),
      user: ownerUser,
      pathname: "/dashboard",
    });
    // Expired tokens are rejected by the session store, so the seed becomes anonymous.
    expect(html).toContain("Checking your session");
  });

  it("renders the loading skeleton and the offline preview variant", () => {
    const loading = renderToStaticMarkup(<AppShell_Loading />);
    expect(loading).toContain("Loading NtangoPOS");
    expect(loading).toContain('aria-busy="true"');

    const offline = renderShell({ token: makeToken({ role: "owner" }), user: ownerUser, pathname: "/dashboard", offline: true });
    expect(offline).toContain("CHILDREN-MARKER");
    expect(offline).toContain("Offline");
    expect(offline).not.toContain("Online");
  });
});
