import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BranchDto } from "@/api/schemas";
import { LowStockCard, LowStockCard_Loading, LowStockCard_Offline } from "@/components/dashboard/low-stock-card";
import { QuickLinks, QuickLinks_Offline, QuickLinks_Loading } from "@/components/dashboard/quick-links";
import { SummaryCard, SummaryCard_Loading, SummaryCard_Offline, summariseDay } from "@/components/dashboard/summary-card";
import { TillDeviceCard, TillDeviceCard_Loading, TillDeviceCard_Offline } from "@/components/dashboard/till-device-card";
import { dashboardContent } from "@/data/dashboard";
import { PartnerListingCard, PartnerListingCard_Offline } from "@/components/owner/partner-listing-card";
import { resolveOwnerTab } from "@/components/owner/owner-client";
import { IDS, cashierUsers, dailySummary, stockLevels } from "./fixtures";

const copy = dashboardContent;

const branches: BranchDto[] = [
  { id: IDS.branchDowntown, tenantId: IDS.tenant, name: "Downtown HQ", location: "KN 3 Rd", status: "active" },
  { id: IDS.branchRemera, tenantId: IDS.tenant, name: "Remera Branch", location: "Remera", status: "active" },
];

describe("summariseDay", () => {
  it("adds up the snapshot numbers from the daily summary", () => {
    const totals = summariseDay(dailySummary);
    expect(totals.totalRwf).toBe(12000);
    expect(totals.saleCount).toBe(4);
    expect(totals.averageRwf).toBe(3000);
    expect(totals.ussdRwf).toBe(3000);
    expect(totals.ussdShare).toBe(25);
    expect(totals.paymentMix).toEqual([
      { method: "cash", label: "Cash", totalRwf: 9000, saleCount: 3, share: 75 },
      { method: "ussd", label: "USSD-QR", totalRwf: 3000, saleCount: 1, share: 25 },
    ]);
    // Cashier rows are sorted by value, biggest first.
    expect(totals.byCashier.map((row) => row.name)).toEqual(["Aline Uwase", "Eric Mugisha"]);
    expect(totals.byCashier[0]).toMatchObject({ totalRwf: 8000, saleCount: 2 });
  });

  it("never throws on missing or empty data", () => {
    const empty = summariseDay(null);
    expect(empty).toMatchObject({ totalRwf: 0, saleCount: 0, averageRwf: 0, ussdRwf: 0, ussdShare: 0 });
    expect(empty.paymentMix).toEqual([]);
    expect(empty.byCashier).toEqual([]);

    const onlyCash = summariseDay({
      ...dailySummary,
      byPaymentType: [{ paymentMethod: "cash", saleCount: 1, totalRwf: 1300, taxTotalRwf: 0 }],
      byCashier: [{ cashierId: IDS.cashier, cashierName: null, saleCount: 1, totalRwf: 1300 }],
    });
    expect(onlyCash.ussdShare).toBe(0);
    expect(onlyCash.paymentMix).toEqual([{ method: "cash", label: "Cash", totalRwf: 1300, saleCount: 1, share: 100 }]);
    expect(onlyCash.byCashier[0]?.name).toBe("Cashier");
  });
});

describe("SummaryCard (Today at a glance)", () => {
  it("renders totals, payment mix and by-cashier rows", () => {
    const html = renderToStaticMarkup(<SummaryCard summary={dailySummary} />);
    expect(html).toContain(copy.sections.snapshot);
    expect(html).toContain(copy.snapshot.sales);
    expect(html).toContain("12,000 RWF");
    expect(html).toContain("25%");
    expect(html).toContain("3,000 RWF");
    expect(html).toContain("Payment mix");
    expect(html).toContain("USSD-QR");
    expect(html).toContain("Aline Uwase");
    expect(html).toContain("Eric Mugisha");
    expect(html).toContain("2026-12-31");
    expect(html).not.toContain(copy.snapshot.empty);
  });

  it("shows an honest empty state when nothing has been sold today", () => {
    const html = renderToStaticMarkup(<SummaryCard summary={{ ...dailySummary, byPaymentType: [], byCashier: [] }} />);
    expect(html).toContain(copy.snapshot.empty);
    expect(html).not.toContain("Payment mix");
  });

  it("marks cached figures as stale and has loading + offline variants", () => {
    const stale = renderToStaticMarkup(<SummaryCard summary={dailySummary} stale />);
    expect(stale).toContain(copy.sections.offline);
    expect(stale).toContain("12,000 RWF");

    const loading = renderToStaticMarkup(<SummaryCard_Loading />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("skeleton");

    const offlineCached = renderToStaticMarkup(<SummaryCard_Offline summary={dailySummary} />);
    expect(offlineCached).toContain(copy.sections.offline);
    expect(offlineCached).toContain("12,000 RWF");

    const offlineEmpty = renderToStaticMarkup(<SummaryCard_Offline />);
    expect(offlineEmpty).toContain(copy.sections.noCache);
    expect(offlineEmpty).not.toContain("12,000 RWF");
  });
});

describe("LowStockCard", () => {
  it("lists low items with quantities and thresholds, and links managers to the stock desk", () => {
    const html = renderToStaticMarkup(
      <LowStockCard levels={stockLevels} branchName="Downtown HQ" canManage />,
    );
    expect(html).toContain(copy.lowStock.title);
    expect(html).toContain("Downtown HQ");
    expect(html).toContain("Rice 25 kg bag");
    expect(html).toContain("2 bag");
    expect(html).toContain("Low level 5 bag");
    expect(html).toContain("32,000 RWF");
    expect(html).toContain("Bar soap");
    expect(html).toContain("0 bar");
    expect(html).toContain('href="/owner?tab=stock"');
    expect(html).toContain(copy.lowStock.cta);
  });

  it("tells cashiers to ask a manager instead of linking to the owner desk", () => {
    const html = renderToStaticMarkup(
      <LowStockCard levels={stockLevels} branchName="Downtown HQ" canManage={false} />,
    );
    expect(html).toContain(copy.lowStock.viewOnly);
    expect(html).not.toContain('href="/owner?tab=stock"');
  });

  it("celebrates a fully stocked branch", () => {
    const html = renderToStaticMarkup(<LowStockCard levels={[]} branchName="Remera Branch" canManage />);
    expect(html).toContain(copy.lowStock.empty);
  });

  it("has loading and offline variants", () => {
    const loading = renderToStaticMarkup(<LowStockCard_Loading />);
    expect(loading).toContain('aria-busy="true"');
    const offlineCached = renderToStaticMarkup(
      <LowStockCard_Offline levels={stockLevels} branchName="Downtown HQ" canManage />,
    );
    expect(offlineCached).toContain("saved on this device");
    expect(offlineCached).toContain("Rice 25 kg bag");
    const offlineEmpty = renderToStaticMarkup(<LowStockCard_Offline levels={null} canManage />);
    expect(offlineEmpty).toContain(copy.sections.noCache);
  });
});

describe("QuickLinks (role-filtered shortcuts)", () => {
  it("gives managers every shortcut including the owner desk", () => {
    const html = renderToStaticMarkup(<QuickLinks role="owner" />);
    expect(html).toContain(copy.sections.quickLinks);
    expect(html).toContain('href="/till"');
    expect(html).toContain('href="/owner?tab=branches"');
    expect(html).toContain('href="/owner?tab=staff"');
    expect(html).toContain('href="/owner?tab=catalogue"');
    expect(html).toContain('href="/owner?tab=stock"');
    expect(html).toContain('href="/owner?tab=channels"');
    expect(html).toContain('href="/owner?tab=receipt"');
    expect(html).toContain('href="/owner?tab=reports"');
    expect(html).toContain('href="/owner?tab=plan"');
    // Dashboard itself is not repeated as a shortcut.
    expect(html).not.toContain('href="/dashboard"');
  });

  it("never shows an owner-desk shortcut to a cashier", () => {
    const html = renderToStaticMarkup(<QuickLinks role="cashier" />);
    expect(html).toContain('href="/till"');
    expect(html).not.toContain("/owner");
    expect(html).not.toContain("Branches");
    expect(html).not.toContain("Catalogue");
  });

  it("has loading and offline variants; offline keeps the static links", () => {
    expect(renderToStaticMarkup(<QuickLinks_Loading />)).toContain("skeleton");
    const offline = renderToStaticMarkup(<QuickLinks_Offline role="cashier" />);
    expect(offline).toContain(copy.sections.quickLinks);
    expect(offline).toContain('href="/till"');
    expect(offline).not.toContain("/owner");
  });
});

describe("TillDeviceCard (cashier sign-in on this browser)", () => {
  it("lets a manager pick a branch and cashier, and explains when a branch has no cashier", () => {
    const html = renderToStaticMarkup(
      <TillDeviceCard
        tenantSlug="anme-trading-demo"
        branches={branches}
        users={cashierUsers}
        current={null}
        onSave={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(html).toContain(copy.device.title);
    expect(html).toContain("Downtown HQ");
    expect(html).toContain("Remera Branch");
    expect(html).toContain(copy.device.save);
    expect(html).not.toContain(copy.device.savedFor);

    const emptyBranch = renderToStaticMarkup(
      <TillDeviceCard
        tenantSlug="anme-trading-demo"
        branches={[{ ...branches[0]!, id: IDS.branchMilk, name: "Empty Branch" }]}
        users={cashierUsers}
        current={{
          tenantSlug: "anme-trading-demo",
          branchId: IDS.branchMilk,
          branchName: "Empty Branch",
          userId: IDS.cashier,
          userName: "Aline Uwase",
        }}
        onSave={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(emptyBranch).toContain(copy.device.noStaff.replace("&", "&amp;"));
  });

  it("shows the saved till binding with a remove button", () => {
    const html = renderToStaticMarkup(
      <TillDeviceCard
        tenantSlug="anme-trading-demo"
        branches={branches}
        users={cashierUsers}
        current={{
          tenantSlug: "anme-trading-demo",
          branchId: IDS.branchDowntown,
          branchName: "Downtown HQ",
          userId: IDS.cashier,
          userName: "Aline Uwase",
        }}
        onSave={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(html).toContain(copy.device.savedFor);
    expect(html).toContain("Downtown HQ · Aline Uwase");
    expect(html).toContain("Shop code: anme-trading-demo");
    expect(html).toContain(copy.device.clear);
    // Only cashiers of the chosen branch are offered.
    expect(html).toContain("Aline Uwase");
    expect(html).not.toContain("Eric Mugisha");
  });

  it("has loading and offline variants", () => {
    expect(renderToStaticMarkup(<TillDeviceCard_Loading />)).toContain('aria-busy="true"');
    const offline = renderToStaticMarkup(<TillDeviceCard_Offline />);
    expect(offline).toContain(copy.device.title);
    expect(offline).toContain(copy.device.offline);
    expect(offline).not.toContain("<form");
  });
});

describe("owner partner listing card and owner tab deep links", () => {
  it("falls back to the offline explanation when rendered without the app query provider", () => {
    const html = renderToStaticMarkup(<PartnerListingCard />);
    expect(html).toContain("Partner directory listing");
    expect(html).toContain("needs a live connection");
    expect(html).not.toContain("<button");
    expect(renderToStaticMarkup(<PartnerListingCard_Offline />)).toContain("Partner directory listing");
  });

  it("resolves ?tab= deep links safely", () => {
    expect(resolveOwnerTab("plan")).toBe("plan");
    expect(resolveOwnerTab("staff")).toBe("staff");
    expect(resolveOwnerTab("reports")).toBe("reports");
    expect(resolveOwnerTab(null)).toBe("branches");
    expect(resolveOwnerTab("")).toBe("branches");
    expect(resolveOwnerTab("not-a-tab")).toBe("branches");
    expect(resolveOwnerTab("__proto__")).toBe("branches");
  });
});
