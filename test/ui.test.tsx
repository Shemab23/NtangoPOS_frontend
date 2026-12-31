import { renderToStaticMarkup } from "react-dom/server";
import type { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { keys } from "@/api/keys";
import { createApiQueryClient } from "@/api/query-client";
import type {
  AuditLogDto,
  BranchDto,
  CategoryDto,
  ProductDto,
  StockMovementDto,
  TaxGroupDto,
  TenantDto,
  UssdChannelDto,
  UserDto,
} from "@/api/schemas";
import { BranchesSection } from "@/components/owner/branches-section";
import { CatalogueSection } from "@/components/owner/catalogue-section";
import { ChannelsSection } from "@/components/owner/channels-section";
import { OwnerClient } from "@/components/owner/owner-client";
import { PlanSection } from "@/components/owner/plan-section";
import { ReceiptSection } from "@/components/owner/receipt-section";
import { ReportsSection } from "@/components/owner/reports-section";
import { StaffSection } from "@/components/owner/staff-section";
import { StockSection } from "@/components/owner/stock-section";
import { PayClient } from "@/components/pay/pay-client";
import { AppProviders } from "@/components/providers";
import { ReceiptClient } from "@/components/receipt/receipt-client";
import { TillScreen } from "@/components/till/till-screen";
import { createSeedState } from "@/data/seed";
import { kigaliToday } from "@/lib/time";
import type { PosState } from "@/lib/types";
import { createPosStore, PosProvider, type PosStore } from "@/state/pos-store";
import { sessionUserFromLogin } from "@/state/session";
import { cashierUsers, dailySummary, IDS, stockLevels } from "./fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

function makeStore(mutate?: (seed: PosState) => PosState): PosStore {
  const seed = createSeedState();
  return createPosStore(mutate ? mutate(seed) : seed, { persist: false, simulateNetwork: false });
}

function render(store: PosStore, node: React.ReactNode): string {
  // For SSR assertions we want the server snapshot to reflect the state we just
  // mutated in the test (in the browser the real store hydrates from localStorage).
  const snapshotStore: PosStore = { ...store, getServerState: () => store.getState() };
  return renderToStaticMarkup(<PosProvider store={snapshotStore}>{node}</PosProvider>);
}

describe("till screen", () => {
  it("renders the default screen with branch, products and status", () => {
    const store = makeStore();
    const html = render(store, <TillScreen />);
    expect(html).toContain("Till · Kimironko");
    expect(html).toContain("Irish potatoes");
    expect(html).toContain("Rice 25 kg bag");
    expect(html).toContain("RWF");
    expect(html).toContain("Online");
    expect(html).toContain("Owner");
    // Empty cart state on the cart panel
    expect(html).toContain("Cart");
  });

  it("shows offline and unsynced badges when the device is offline", () => {
    const store = makeStore();
    store.setOfflineSim(true);
    store.addToCart("p-salt", 1000);
    store.completeCashSale(1000);
    const html = render(store, <TillScreen />);
    expect(html).toContain("Offline");
    expect(html).toContain("Connection: Offline, 1 unsynced.");
    expect(html).toContain("unsynced sale");
  });
});

describe("USSD-QR pay screen", () => {
  function pendingStore(): { store: PosStore; intentId: string } {
    const store = makeStore();
    store.setCartCustomer("Claudine Mukamana");
    store.addToCart("p-potato", 2000); // 1,700
    const intentId = store.createIntent("ch-mtn");
    if (!intentId) throw new Error("intent was not created");
    return { store, intentId };
  }

  it("shows the QR, raw USSD string, account name and payer-name gate", () => {
    const { store, intentId } = pendingStore();
    const html = render(store, <PayClient intentId={intentId} />);
    expect(html).toContain("Raw USSD string");
    expect(html).toContain("*182*8*1*123456*1700#");
    expect(html).toContain("1,700");
    expect(html).toContain("Pay to this account name");
    expect(html).toContain("NTANGO STAPLES LTD");
    expect(html).toContain("Recipient 123456");
    expect(html).toContain("Payer&#x27;s name (required)");
    expect(html).toContain("Confirm payment received");
    expect(html).toContain("Minimise to tray");
    expect(html).toContain("Cancel QR and return items to the cart");
    expect(html).toContain("No automatic check — you confirm.");
    // A real QR SVG is generated locally from the tel: payload.
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="QR code for MTN MoMoPay payment of 1,700 RWF"');
    // No automatic verification spinner or polling language.
    expect(html.toLowerCase()).not.toContain("waiting for payment");
  });

  it("shows a cancelled QR as logged and never confirmable", () => {
    const { store, intentId } = pendingStore();
    store.cancelIntent(intentId, { restore: true });
    const html = render(store, <PayClient intentId={intentId} />);
    expect(html).toContain("This QR was cancelled.");
    expect(html).toContain("Cancelled QR · not confirmable");
    expect(html).toContain("can never be confirmed");
    expect(html).toContain("*182*8*1*123456*1700#");
    expect(html).not.toContain("Confirm payment received");
    expect(html).toContain("items went back to the till");
  });

  it("shows a confirmed QR as already recorded with a receipt link", () => {
    const { store, intentId } = pendingStore();
    const result = store.confirmIntent(intentId, "Claudine Mukamana");
    if (!result.ok) throw new Error(result.error);
    const html = render(store, <PayClient intentId={intentId} />);
    expect(html).toContain("Already confirmed");
    expect(html).toContain("cannot be confirmed a second time");
    expect(html).toContain(`/receipt/${result.saleId}`);
    expect(html).not.toContain("Confirm payment received");
  });

  it("shows a not-found state for an unknown payment", () => {
    const store = makeStore();
    store.hydrate();
    const html = render(store, <PayClient intentId="missing" />);
    expect(html).toContain("Payment request not found");
    expect(html).toContain("Back to till");
  });
});

describe("thermal receipt screen", () => {
  it("renders the seeded USSD sale with totals, payer, tax and disclaimer", () => {
    const store = makeStore();
    store.hydrate();
    const html = render(store, <ReceiptClient saleId="sale-seed-0005" />);
    expect(html).toContain("Ntango Staples");
    expect(html).toContain("KIM-0003");
    expect(html).toContain("Claudine Mukamana");
    expect(html).toContain("Irish potatoes");
    expect(html).toContain("10,165");
    expect(html).toContain("NTANGO STAPLES LTD");
    expect(html).toContain("MTN MoMoPay");
    expect(html).toContain("Print receipt");
    expect(html).toContain("58 mm");
    expect(html).toContain("80 mm");
    expect(html).toContain("not an EBM/EIS fiscal invoice");
    expect(html).toContain("Loyalty 5%");
    expect(html).toContain("Murakoze cyane");
    expect(html).toContain("Synced");
  });

  it("marks an offline receipt as waiting to sync", () => {
    const store = makeStore();
    store.hydrate();
    store.setOfflineSim(true);
    store.addToCart("p-salt", 1000);
    const result = store.completeCashSale(1000);
    if (!result.ok) throw new Error(result.error);
    const html = render(store, <ReceiptClient saleId={result.saleId} />);
    expect(html).toContain("Saved offline · waiting to sync");
    expect(html).toContain("Cash");
    expect(html).toContain("KIM-0004");
  });

  it("shows a not-found state for an unknown receipt", () => {
    const store = makeStore();
    store.hydrate();
    const html = render(store, <ReceiptClient saleId="missing" />);
    expect(html).toContain("Receipt not found");
  });
});

// ---------------------------------------------------------------------------
// Owner desk: API-backed sections rendered against a seeded TanStack Query
// cache (same query keys the real hooks register under: ["api", ...key]).
// ---------------------------------------------------------------------------

const OWNER_ID = "46464646-4646-4646-8646-464646464646";
const BRANCH_THIRD = "45454545-4545-4545-8545-454545454545";
const TAX_VAT = "71717171-7171-4171-8171-717171717171";
const TAX_EXEMPT = "70707070-7070-4070-8070-707070707070";
const TODAY = kigaliToday();

const ownerTenant: TenantDto = {
  id: IDS.tenant,
  name: "Ntango Staples",
  slug: "ntango-staples",
  status: "active",
  planName: "Pilot · Freemium",
  kind: "grocery",
  logoUrl: "https://cdn.example.test/ntango-staples.webp",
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
  receiptFooter: "Murakoze cyane",
  businessPhone: "0788 123 456",
  businessAddress: "KN 3 Rd, Kigali",
  businessTin: "102345678",
  receiptVisibility: { showTin: true, showPhone: true, showAddress: true, showTaxBreakdown: true },
};

const ownerBranches: BranchDto[] = [
  { id: IDS.branchDowntown, tenantId: IDS.tenant, name: "Kimironko", location: "KG 11 Ave, Kimironko", status: "active" },
  { id: IDS.branchRemera, tenantId: IDS.tenant, name: "Nyamirambo", location: "KN 7 Ave", status: "active" },
  { id: BRANCH_THIRD, tenantId: IDS.tenant, name: "Remera", location: "Remera, Kigali", status: "active" },
];

const ownerUsers: UserDto[] = [
  {
    id: OWNER_ID,
    tenantId: IDS.tenant,
    branchId: null,
    name: "Jean Claude",
    email: "owner@ntango.rw",
    role: "owner",
    isActive: true,
  },
  ...cashierUsers,
];

const ownerCategories: CategoryDto[] = [
  { id: IDS.catGrains, tenantId: IDS.tenant, name: "Grains & flour" },
  { id: IDS.catCooking, tenantId: IDS.tenant, name: "Cooking oil" },
  { id: IDS.catCleaning, tenantId: IDS.tenant, name: "Cleaning" },
];

const ownerTaxGroups: TaxGroupDto[] = [
  { id: TAX_EXEMPT, tenantId: IDS.tenant, name: "Exempt", ratePercent: "0", mode: "inclusive", isDefault: true },
  { id: TAX_VAT, tenantId: IDS.tenant, name: "VAT 18%", ratePercent: "18", mode: "inclusive", isDefault: false },
];

const ownerProducts: ProductDto[] = [
  {
    id: IDS.productRice,
    tenantId: IDS.tenant,
    categoryId: IDS.catGrains,
    taxGroupId: TAX_VAT,
    sku: "RICE-25",
    name: "Rice 25 kg bag",
    unitLabel: "bag",
    allowFractional: false,
    priceRwf: 32000,
    costRwf: 28000,
    lowStockThreshold: "5",
    isActive: true,
  },
  {
    id: IDS.productOil,
    tenantId: IDS.tenant,
    categoryId: IDS.catCooking,
    taxGroupId: TAX_EXEMPT,
    sku: "OIL-5",
    name: "Cooking oil 5 L",
    unitLabel: "bottle",
    allowFractional: false,
    priceRwf: 14500,
    costRwf: 12000,
    lowStockThreshold: "6",
    isActive: true,
  },
  {
    id: IDS.productSoap,
    tenantId: IDS.tenant,
    categoryId: IDS.catCleaning,
    taxGroupId: TAX_VAT,
    sku: null,
    name: "Bar soap",
    unitLabel: "bar",
    allowFractional: false,
    priceRwf: 1200,
    costRwf: null,
    lowStockThreshold: "10",
    isActive: false,
  },
];

const ownerLevels = [
  ...stockLevels,
  {
    productId: IDS.productOil,
    name: "Cooking oil 5 L",
    unitLabel: "bottle",
    priceRwf: 14500,
    currentStock: 8,
    lowStockThreshold: 6,
    isLowStock: false,
  },
];

const ownerMovements: StockMovementDto[] = [
  {
    id: "51515151-5151-4151-8151-515151515151",
    tenantId: IDS.tenant,
    branchId: IDS.branchDowntown,
    productId: IDS.productRice,
    type: "restock",
    quantityDelta: "10",
    reason: "Opening stock count",
    createdByUserId: OWNER_ID,
    createdAt: "2026-12-30T09:00:00.000Z",
  },
];

const ownerChannels: UssdChannelDto[] = [
  {
    id: "80808080-8080-4080-8080-808080808080",
    tenantId: IDS.tenant,
    label: "MTN MoMoPay",
    recipientType: "merchant_code",
    recipientValue: "123456",
    accountName: "NTANGO STAPLES LTD",
    ussdTemplate: "*182*8*1*{code}*{amount}#",
    isActive: true,
  },
  {
    id: "81818181-8181-4181-8181-818181818181",
    tenantId: IDS.tenant,
    label: "Airtel Money",
    recipientType: "merchant_code",
    recipientValue: "654321",
    accountName: "NTANGO STAPLES LTD",
    ussdTemplate: "*185*9*{code}*{amount}#",
    isActive: true,
  },
  {
    id: "82828282-8282-4282-8282-828282828282",
    tenantId: IDS.tenant,
    label: "BK Pay",
    recipientType: "phone_number",
    recipientValue: "0788123456",
    accountName: "NTANGO STAPLES LTD",
    ussdTemplate: "*233*1*{phone}*{amount}#",
    isActive: true,
  },
  {
    id: "83838383-8383-4383-8383-838383838383",
    tenantId: IDS.tenant,
    label: "Old wallet",
    recipientType: "merchant_code",
    recipientValue: "999999",
    accountName: "NTANGO STAPLES LTD",
    ussdTemplate: "*100*1*{code}*{amount}#",
    isActive: false,
  },
];

const ownerAuditLogs: AuditLogDto[] = [
  {
    id: "91919191-9191-4191-8191-919191919191",
    tenantId: IDS.tenant,
    actorUserId: OWNER_ID,
    action: "payment.intent",
    entityType: "payment_intent",
    entityId: null,
    metadata: { channel: "MTN MoMoPay" },
    createdAt: "2026-12-31T10:00:00.000Z",
  },
  {
    id: "92929292-9292-4292-8292-929292929292",
    tenantId: IDS.tenant,
    actorUserId: OWNER_ID,
    action: "settings.updated",
    entityType: "tenant",
    entityId: IDS.tenant,
    metadata: { fields: "receiptFooter" },
    createdAt: "2026-12-31T09:00:00.000Z",
  },
];

function ownerToken(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      tenantId: IDS.tenant,
      userId: OWNER_ID,
      role: "owner",
      branchId: null,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "utf8",
  ).toString("base64url");
  return `${header}.${payload}.test-signature`;
}

function ownerQueryClient(overrides: { tenant?: Partial<TenantDto> } = {}): QueryClient {
  const client = createApiQueryClient();
  const tenant: TenantDto = { ...ownerTenant, ...overrides.tenant };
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
  client.setQueryData(["api", ...keys.auditLogs()], ownerAuditLogs);
  client.setQueryData(["api", ...keys.branches()], ownerBranches);
  client.setQueryData(["api", ...keys.users()], ownerUsers);
  client.setQueryData(["api", ...keys.categories()], ownerCategories);
  client.setQueryData(["api", ...keys.taxGroups()], ownerTaxGroups);
  client.setQueryData(["api", ...keys.products()], ownerProducts);
  client.setQueryData(["api", ...keys.channels()], ownerChannels);
  client.setQueryData(["api", ...keys.stockLevels(IDS.branchDowntown, false)], ownerLevels);
  client.setQueryData(["api", ...keys.movements(IDS.branchDowntown)], ownerMovements);
  client.setQueryData(["api", ...keys.dailySummary(TODAY, null)], {
    ...dailySummary,
    date: TODAY,
    branchId: "all",
  });
  return client;
}

function renderOwner(client: QueryClient, node: React.ReactNode): string {
  return renderToStaticMarkup(
    <AppProviders
      queryClient={client}
      storage={null}
      initialSession={{
        token: ownerToken(),
        user: sessionUserFromLogin({
          id: OWNER_ID,
          name: "Jean Claude",
          email: "owner@ntango.rw",
          role: "owner",
          tenantName: ownerTenant.name,
          tenantSlug: ownerTenant.slug,
          tenantLogoUrl: ownerTenant.logoUrl ?? null,
          tenantKind: ownerTenant.kind ?? null,
        }),
      }}
    >
      {node}
    </AppProviders>,
  );
}

function makeOwnerClient(overrides: { tenant?: Partial<TenantDto> } = {}): QueryClient {
  return ownerQueryClient(overrides);
}

describe("owner desk", () => {
  it("renders the owner identity header, full tab rail and default profile panel", () => {
    const html = renderOwner(makeOwnerClient(), <OwnerClient />);
    expect(html).toContain("Owner · Jean Claude");
    expect(html).toContain("Ntango Staples");
    expect(html).toContain("Pilot · Freemium");
    expect(html).toContain("partners/ntango-staples");
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Owner sections"');
    for (const tab of [
      "Profile",
      "Branches",
      "Staff &amp; PINs",
      "Catalogue &amp; tax",
      "Stock",
      "USSD channels",
      "Receipt &amp; loyalty",
      "Reports &amp; CSV",
      "Plan &amp; change log",
    ]) {
      expect(html).toContain(tab);
    }
    // Default panel is the business profile.
    expect(html).toMatch(/id="owner-tab-profile"[^>]*aria-selected="true"/);
    expect(html).toContain("Business profile");
    expect(html).toContain("Logo URL (stored on R2)");
    expect(html).toContain("Save profile");
    // The owner is labelled Owner, never Manager.
    expect(html).not.toContain("Manager");
  });

  it("opens the requested tab panel with branches and the plan cap usage", () => {
    const html = renderOwner(makeOwnerClient(), <OwnerClient initialTab="branches" />);
    expect(html).toMatch(/id="owner-tab-branches"[^>]*aria-selected="true"/);
    expect(html).toContain("Kimironko");
    expect(html).toContain("Nyamirambo");
    expect(html).toContain("Remera");
    expect(html).toContain("Plan limit: 3 of 3 used");
  });

  it("renders staff, catalogue and stock from the saved API data", () => {
    expect(renderOwner(makeOwnerClient(), <StaffSection />)).toContain("Jean Claude");
    const staff = renderOwner(makeOwnerClient(), <StaffSection />);
    expect(staff).toContain("Owner");
    expect(staff).toContain("Aline Uwase");
    expect(staff).toContain("Kimironko");
    expect(staff).toContain("Staff seats: 3 of 6 used");
    expect(staff).toContain("Reset PIN");
    expect(staff).toContain("Add cashier");

    const catalogue = renderOwner(makeOwnerClient(), <CatalogueSection />);
    expect(catalogue).toContain("Rice 25 kg bag");
    expect(catalogue).toContain("VAT 18%");
    expect(catalogue).toContain("Products (3)");
    expect(catalogue).toContain("Tax groups (2)");
    expect(catalogue).toContain("Add product");

    const stock = renderOwner(makeOwnerClient(), <StockSection />);
    expect(stock).toContain("Cooking oil 5 L");
    expect(stock).toContain("Opening stock count");
    expect(stock).toContain("Receive stock");
    expect(stock).toContain("Kimironko");
  });

  it("renders USSD channel editors with live preview, raw tel payload and guarded delete", () => {
    const html = renderOwner(makeOwnerClient(), <ChannelsSection />);
    expect(html).toContain("USSD-QR channels");
    expect(html).toContain("MTN MoMoPay");
    expect(html).toContain("*182*8*1*123456*5000#");
    expect(html).toContain("tel:*182*8*1*123456*5000%23");
    expect(html).toContain("Airtel Money");
    expect(html).toContain("BK Pay");
    expect(html).toContain("Off the till");
    expect(html).toContain("3 of 4 channels are live on the till right now.");
    expect(html).toContain("Save channel");
    expect(html).toContain("Delete forever");
    expect(html).toContain("Test every real merchant code with a small live payment at onboarding");
  });

  it("renders receipt settings and the single loyalty rule from the API", () => {
    const html = renderOwner(makeOwnerClient(), <ReceiptSection />);
    expect(html).toContain("Receipt settings");
    expect(html).toContain("Save receipt settings");
    expect(html).toContain("Shop name, phone, address and TIN come from your Business profile");
    expect(html).toContain("Receipt logo URL");
    expect(html).toContain("Loyalty rule");
    expect(html).toContain("Customers with 5+ marks get 5% off baskets from 5,000 RWF.");
    expect(html).toContain("Save loyalty rule");
    expect(html).toContain("A 5,000 RWF basket would take 250 RWF off.");
    // No local latest-sale preview in the API-backed owner desk.
    expect(html).not.toContain("Preview latest receipt");
  });

  it("renders the daily summary and server CSV export controls", () => {
    const html = renderOwner(makeOwnerClient(), <ReportsSection />);
    expect(html).toContain("Daily summary");
    expect(html).toContain("Collected");
    expect(html).toContain("Payment mix");
    expect(html).toContain("By cashier");
    expect(html).toContain("Aline Uwase");
    expect(html).toContain("Export CSV");
    expect(html).toContain("Download CSV");
    expect(html).toContain("All branches");
    expect(html).toContain("12,000");
  });

  it("renders plan flags, partner listing, connection and the audit change log", () => {
    const html = renderOwner(makeOwnerClient(), <PlanSection />);
    expect(html).toContain("Partner directory listing");
    expect(html).toContain("Save listing");
    expect(html).toContain("Plan &amp; flags");
    expect(html).toContain("Pilot · Freemium");
    expect(html).toContain("3 branches");
    expect(html).toContain("6 seats");
    expect(html).toContain("90 days");
    expect(html).toContain("Connection");
    expect(html).toContain("Online");
    expect(html).toContain("Change log");
    expect(html).toContain("payment.intent");
    expect(html).toContain("Jean Claude");
    expect(html).toContain("no billing screen");
  });

  it("shows plan-gated add-ons as unavailable without blocking selling", () => {
    const tenant = { receiptBranding: false, loyaltyDiscounts: false, advancedExports: false };
    expect(renderOwner(makeOwnerClient({ tenant }), <PlanSection />)).toContain("Not included");
    const receipt = renderOwner(makeOwnerClient({ tenant }), <ReceiptSection />);
    expect(receipt).toContain("Receipt branding is not included on this plan.");
    expect(receipt).toContain("Loyalty discounts are not included on this plan.");
    expect(receipt).toContain("No discount is applied while loyalty discounts are not included on this plan.");
    const reports = renderOwner(makeOwnerClient({ tenant }), <ReportsSection />);
    expect(reports).toContain("advanced exports add-on");
    expect(reports).toContain("Download CSV");
  });

  it("renders the branches section with plan cap usage and guarded delete", () => {
    const html = renderOwner(makeOwnerClient(), <BranchesSection />);
    expect(html).toContain("Add a branch");
    expect(html).toContain("Plan limit: 3 of 3 used");
    expect(html).toContain("A plan change is done by hand by the NtangoPOS team");
    expect(html).toContain("Delete forever");
  });
});
