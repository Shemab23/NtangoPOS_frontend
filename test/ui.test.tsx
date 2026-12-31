import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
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
import { ReceiptClient } from "@/components/receipt/receipt-client";
import { TillScreen } from "@/components/till/till-screen";
import { createSeedState } from "@/data/seed";
import type { PosState } from "@/lib/types";
import { createPosStore, PosProvider, type PosStore } from "@/state/pos-store";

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

describe("owner desk", () => {
  it("renders the carved owner header, tabs and branches panel", () => {
    const store = makeStore();
    const html = render(store, <OwnerClient />);
    expect(html).toContain("The quiet side of the shop.");
    expect(html).toContain("Owner desk · Ntango Staples");
    expect(html).toContain("Pilot · Freemium");
    expect(html).toContain("Back to till");
    expect(html).toContain('role="tablist"');
    for (const tab of [
      "Branches",
      "Staff &amp; PINs",
      "Catalogue &amp; tax",
      "Stock",
      "USSD channels",
      "Receipt &amp; loyalty",
      "Reports &amp; CSV",
      "Plan &amp; device",
    ]) {
      expect(html).toContain(tab);
    }
    // Default panel is Branches
    expect(html).toContain("Kimironko");
    expect(html).toContain("Nyamirambo");
    expect(html).toContain("Remera");
  });

  it("renders the staff, catalogue and stock sections", () => {
    const store = makeStore();
    expect(render(store, <StaffSection />)).toContain("Aline Uwase");
    const catalogue = render(store, <CatalogueSection />);
    expect(catalogue).toContain("Rice 25 kg bag");
    expect(catalogue).toContain("VAT 18%");
    const stock = render(store, <StockSection />);
    expect(stock).toContain("Cooking oil 5 L");
    expect(stock).toContain("Opening stock count");
  });

  it("renders USSD channel cards with live preview and raw tel payload", () => {
    const store = makeStore();
    const html = render(store, <ChannelsSection />);
    expect(html).toContain("USSD-QR channels");
    expect(html).toContain("MTN MoMoPay");
    expect(html).toContain("*182*8*1*123456*5000#");
    expect(html).toContain("tel:*182*8*1*123456*5000%23");
    expect(html).toContain("Airtel Money");
    expect(html).toContain("BK Pay");
    expect(html).toContain("Off the till");
    expect(html).toContain("3 of 4 channels are live on the till right now.");
    expect(html).toContain("Save channel");
    expect(html).toContain("Confirm this code with the provider at onboarding.");
  });

  it("renders receipt settings and the single loyalty rule", () => {
    const store = makeStore();
    const html = render(store, <ReceiptSection />);
    expect(html).toContain("Receipt settings");
    expect(html).toContain("Save receipt settings");
    expect(html).toContain("Loyalty rule");
    expect(html).toContain("Customers with 5+ marks get 5% off baskets from 5,000 RWF.");
    expect(html).toContain("Save loyalty rule");
    expect(html).toContain("A 5,000 RWF basket would take 250 RWF off.");
    expect(html).toContain("Preview latest receipt");
  });

  it("renders reports with today's sales and CSV export controls", () => {
    const store = makeStore();
    const html = render(store, <ReportsSection />);
    expect(html).toContain("Sales report");
    expect(html).toContain("Collected");
    expect(html).toContain("Top items by value");
    expect(html).toContain("Tax breakdown");
    expect(html).toContain("KIM-0003");
    expect(html).toContain("REM-0001");
    expect(html).toContain("Export CSV");
    expect(html).toContain("Download CSV");
    expect(html).toContain("sale lines from");
    // Yesterday's sale is outside today's range
    expect(html).not.toContain("NYA-0001");
  });

  it("renders plan, device sync and audit sections", () => {
    const store = makeStore();
    store.addToCart("p-salt", 1000);
    store.createIntent("ch-mtn");
    const html = render(store, <PlanSection />);
    expect(html).toContain("Plan &amp; flags");
    expect(html).toContain("Pilot · Freemium");
    expect(html).toContain("Active — opened manually");
    expect(html).toContain("3 branches");
    expect(html).toContain("6 seats");
    expect(html).toContain("90 days");
    expect(html).toContain("This device &amp; sync");
    expect(html).toContain("Online");
    expect(html).toContain("Test offline mode");
    expect(html).toContain("Change log");
    expect(html).toContain("payment.intent");
    expect(html).toContain("no billing screen");
  });

  it("shows plan-gated add-ons as unavailable without blocking selling", () => {
    const store = makeStore((seed) => ({
      ...seed,
      tenant: {
        ...seed.tenant,
        flags: { ...seed.tenant.flags, receiptBranding: false, loyaltyDiscounts: false, advancedExports: false },
      },
    }));
    expect(render(store, <PlanSection />)).toContain("Not included");
    const receipt = render(store, <ReceiptSection />);
    expect(receipt).toContain("Receipt branding is not included on this plan.");
    expect(receipt).toContain("Loyalty discounts are not included on this plan.");
    expect(receipt).toContain("Loyalty discount rule is off. Marks still add up.");
    const reports = render(store, <ReportsSection />);
    expect(reports).toContain("advanced exports add-on");
    expect(reports).toContain("Download CSV");
  });

  it("renders the branches section with plan cap notice", () => {
    const store = makeStore();
    const html = render(store, <BranchesSection />);
    expect(html).toContain("Add a branch");
    expect(html).toContain("Plan limit: 3 of 3 used");
    expect(html).toContain("A plan change is done by hand by the NtangoPOS team");
  });
});
