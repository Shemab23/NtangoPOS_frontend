// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiToken } from "@/api/client";
import { ApiError } from "@/api/errors";
import { keys } from "@/api/keys";
import { createApiQueryClient } from "@/api/query-client";
import type { TenantDto } from "@/api/schemas";
import { HardDeleteAction } from "@/components/owner/owner-ui";
import { ProfileSection } from "@/components/owner/profile-section";
import { AppProviders } from "@/components/providers";
import { IDS } from "./fixtures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tenant: TenantDto = {
  id: IDS.tenant,
  name: "Ntango Staples",
  slug: "ntango-staples",
  status: "active",
  planName: "Pilot · Freemium",
  kind: "grocery",
  logoUrl: null,
  isPartner: true,
  acceptsOnlineOrders: true,
  maxBranches: 3,
  maxUsers: 6,
  historyDays: 90,
  receiptBranding: true,
  loyaltyDiscounts: true,
  advancedExports: true,
  loyaltyMinScore: 5,
  loyaltyMinBasketRwf: 5000,
  loyaltyDiscountType: "percent",
  loyaltyDiscountValue: 5,
  receiptLogoUrl: null,
  receiptHeader: null,
  receiptFooter: null,
  businessPhone: "0788 123 456",
  businessAddress: "KN 3 Rd, Kigali",
  businessTin: "102345678",
  receiptVisibility: { showTin: true, showPhone: true, showAddress: true, showTaxBreakdown: true },
};

function testToken(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      tenantId: IDS.tenant,
      userId: "46464646-4646-4646-8646-464646464646",
      role: "owner",
      branchId: null,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "utf8",
  ).toString("base64url");
  return `${header}.${payload}.test-signature`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mount(node: React.ReactNode): HTMLDivElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(node);
  });
  return container;
}

function buttonWithText(scope: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(scope.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`No button containing "${text}"`);
  return button as HTMLButtonElement;
}

beforeEach(() => {
  setApiToken(null);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  document.body.innerHTML = "";
  root = null;
  container = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setApiToken(null);
});

describe("owner hard delete", () => {
  it("asks for confirmation and surfaces a blocked delete message verbatim", async () => {
    const message = "This branch has sales history and cannot be deleted. Close it instead.";
    const onConfirm = vi.fn(async () => {
      throw new ApiError({ code: "HARD_DELETE_BLOCKED", message, status: 409 });
    });
    const el = mount(
      <HardDeleteAction description="Permanently remove Downtown HQ?" onConfirm={onConfirm} />,
    );
    expect(el.textContent).toContain("Delete forever");

    await act(async () => {
      buttonWithText(el, "Delete forever").click();
    });
    expect(el.textContent).toContain("Permanently remove Downtown HQ?");
    expect(onConfirm).not.toHaveBeenCalled();

    await act(async () => {
      buttonWithText(el, "Yes, delete forever").click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain(message);
    // Still confirmable so the owner can cancel after reading the reason.
    expect(buttonWithText(el, "Cancel")).toBeTruthy();
  });

  it("closes the confirmation once the API accepts the delete", async () => {
    const onConfirm = vi.fn(async () => undefined);
    const el = mount(
      <HardDeleteAction description="Permanently remove the old channel?" onConfirm={onConfirm} />,
    );
    await act(async () => {
      buttonWithText(el, "Delete forever").click();
    });
    await act(async () => {
      buttonWithText(el, "Yes, delete forever").click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(el.textContent).not.toContain("Yes, delete forever");
    expect(el.textContent).toContain("Delete forever");
  });
});

describe("owner business profile", () => {
  it("saves the business profile over PATCH /api/tenant/settings and updates the cached tenant", async () => {
    const updated: TenantDto = {
      ...tenant,
      name: "Ntango Fresh",
      kind: "boutique",
      logoUrl: "https://cdn.example.test/ntango-fresh.webp",
      businessPhone: "0788 123 456",
    };
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "PATCH") {
        expect(String(url)).toContain("/api/tenant/settings");
        return json({ tenant: updated });
      }
      return json({ tenant: updated });
    });
    vi.stubGlobal("fetch", fetchImpl);
    setApiToken("test-token");

    const client = createApiQueryClient();
    client.setQueryData(["api", ...keys.tenant()], tenant);
    client.setQueryData(["api", ...keys.flags()], {
      status: tenant.status,
      planName: tenant.planName,
      maxBranches: tenant.maxBranches,
      maxUsers: tenant.maxUsers,
      historyDays: tenant.historyDays,
      receiptBranding: tenant.receiptBranding,
      loyaltyDiscounts: tenant.loyaltyDiscounts,
      advancedExports: tenant.advancedExports,
    });

    const el = mount(
      <AppProviders queryClient={client} storage={null} initialSession={{ token: testToken() }}>
        <ProfileSection />
      </AppProviders>,
    );
    expect(el.textContent).toContain("Business profile");

    const nameInput = el.querySelector<HTMLInputElement>("#bp-name");
    const logoInput = el.querySelector<HTMLInputElement>("#bp-logo");
    if (!nameInput || !logoInput) throw new Error("profile form did not render");
    const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;

    await act(async () => {
      valueSetter.call(nameInput, "Ntango Fresh");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
      valueSetter.call(logoInput, "https://cdn.example.test/ntango-fresh.webp");
      logoInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const save = buttonWithText(el, "Save profile");
    expect(save.disabled).toBe(false);
    const form = el.querySelector("form");
    if (!form) throw new Error("profile form did not render");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    // Let the mutation settle and the post-save invalidation finish.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const patchCall = (fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).find(
      ([, init]) => init?.method === "PATCH",
    );
    expect(patchCall).toBeTruthy();
    expect(JSON.parse(String(patchCall![1].body))).toMatchObject({
      name: "Ntango Fresh",
      logoUrl: "https://cdn.example.test/ntango-fresh.webp",
      businessPhone: "0788 123 456",
    });
    expect(el.textContent).toContain("Business profile saved");
    expect(client.getQueryData<TenantDto>(["api", ...keys.tenant()])).toMatchObject({
      name: "Ntango Fresh",
      kind: "boutique",
      logoUrl: "https://cdn.example.test/ntango-fresh.webp",
    });
  });
});
