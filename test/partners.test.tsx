import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PartnerCard,
  PartnerCard_Loading,
  PartnerCard_Offline,
} from "@/components/partners/partner-card";
import {
  PartnerHeader,
  PartnerProfileView,
  PartnerProfile_Error,
  PartnerProfile_Loading,
  PartnerProfile_Offline,
} from "@/components/partners/partner-profile";
import {
  PartnersDirectory_Error,
  PartnersDirectory_Loading,
  PartnersDirectory_Offline,
  PartnersResults,
} from "@/components/partners/partners-client";
import { partnersContent } from "@/data/partners";
import {
  categoriesWithStock,
  countInStock,
  filterPartnerProducts,
  formatStockQuantity,
  partnerHasProductInStock,
  partnerHasStock,
  partnerLocation,
  productStockState,
  telLink,
  whatsappOrderLink,
} from "@/lib/partners";
import { partnersResponseSchema, partnerResponseSchema } from "@/api/schemas";
import {
  PARTNER_HISTORY_KEY,
  PARTNER_HISTORY_LIMIT,
  clearPartnerHistory,
  pushPartnerHistory,
  readPartnerHistory,
  type HistoryStorage,
} from "@/lib/partner-history";
import { IDS, closedPartnerDetail, closedPartnerSummary, partnerDetail, partnerSummary } from "./fixtures";

const copy = partnersContent;

/** HTML attributes escape "&" as "&amp;". */
function attr(url: string): string {
  return url.replace(/&/g, "&amp;");
}

/** Text nodes also escape apostrophes ("shop's" -> "shop&#x27;s"). */
function text(value: string): string {
  return attr(value).replace(/'/g, "&#x27;");
}

/** The view-shop link label as it appears in server-rendered HTML. */
const viewShop = copy.card.viewShop.replace(/&/g, "&amp;");

/** Header + catalogue as /partners/[slug] composes them. */
function renderProfile(partner: typeof partnerDetail, savedNotice = false): string {
  return renderToStaticMarkup(
    <>
      <PartnerHeader partner={partner} />
      <PartnerProfileView partner={partner} savedNotice={savedNotice} />
    </>,
  );
}

describe("partner helpers", () => {
  const [rice, , soap] = partnerDetail.products;

  it("reports stock per chosen branch, or anywhere when no branch is chosen", () => {
    expect(productStockState(rice!, IDS.branchDowntown)).toBe("in");
    expect(productStockState(rice!, IDS.branchRemera)).toBe("out");
    expect(productStockState(rice!, null)).toBe("in");
    expect(productStockState(soap!, IDS.branchDowntown)).toBe("out");
    expect(productStockState(soap!, null)).toBe("out");
    // A product with no entry for that branch is simply not stocked there.
    expect(
      productStockState({ ...rice!, stockByBranch: { [IDS.branchRemera]: { currentStock: 0, inStock: false } } }, IDS.branchDowntown),
    ).toBe("not_stocked");
  });

  it("filters by branch stock, category and free text", () => {
    expect(filterPartnerProducts(partnerDetail.products, { branchId: IDS.branchDowntown }).map((p) => p.name)).toEqual([
      "Rice 25 kg bag",
    ]);
    expect(filterPartnerProducts(partnerDetail.products, { branchId: IDS.branchRemera }).map((p) => p.name)).toEqual([
      "Cooking oil 5 L",
    ]);
    expect(filterPartnerProducts(partnerDetail.products, { categoryId: IDS.catCleaning }).map((p) => p.name)).toEqual([
      "Bar soap",
    ]);
    expect(filterPartnerProducts(partnerDetail.products, { query: "  RICE 25 " }).map((p) => p.name)).toEqual([
      "Rice 25 kg bag",
    ]);
    // Free text also matches the category name and the SKU.
    expect(filterPartnerProducts(partnerDetail.products, { query: "oil" }).map((p) => p.sku)).toEqual(["OIL-5"]);
    expect(filterPartnerProducts(partnerDetail.products, { query: "cleaning" }).map((p) => p.name)).toEqual(["Bar soap"]);
    expect(filterPartnerProducts(partnerDetail.products, { query: "rice remera" })).toEqual([]);
    expect(filterPartnerProducts(partnerDetail.products, { branchId: IDS.branchDowntown, query: "oil" })).toEqual([]);
    expect(filterPartnerProducts(partnerDetail.products)).toHaveLength(3);
  });

  it("counts in-stock products and narrows categories to those with stock", () => {
    expect(countInStock(partnerDetail.products, null)).toBe(2);
    expect(countInStock(partnerDetail.products, IDS.branchDowntown)).toBe(1);
    expect(countInStock(partnerDetail.products, IDS.branchRemera)).toBe(1);
    expect(categoriesWithStock(partnerDetail, partnerDetail.products, null).map((c) => c.name)).toEqual([
      "Grains & flour",
      "Cooking oil",
    ]);
    expect(categoriesWithStock(partnerDetail, partnerDetail.products, IDS.branchDowntown).map((c) => c.name)).toEqual([
      "Grains & flour",
    ]);
    expect(categoriesWithStock(partnerDetail, partnerDetail.products, IDS.branchRemera).map((c) => c.name)).toEqual([
      "Cooking oil",
    ]);
  });

  it("knows whether a shop has anything in stock", () => {
    expect(partnerHasProductInStock(partnerSummary, rice!)).toBe(true);
    expect(partnerHasProductInStock(partnerSummary, soap!)).toBe(false);
    expect(partnerHasStock(partnerSummary, partnerDetail.products)).toBe(true);
    expect(partnerHasStock(closedPartnerSummary, closedPartnerDetail.products)).toBe(false);
  });

  it("formats location and stock quantities", () => {
    expect(partnerLocation(partnerSummary)).toBe("KN 3 Rd, Kigali");
    expect(partnerLocation(closedPartnerSummary)).toBe("Rwanda");
    expect(partnerLocation({ location: "   " }, "Kigali")).toBe("Kigali");
    expect(formatStockQuantity(12.0)).toBe("12");
    expect(formatStockQuantity(99.3)).toBe("99.3");
    expect(formatStockQuantity(1.23456)).toBe("1.235");
    expect(formatStockQuantity(Number.NaN)).toBe("0");
  });

  it("builds wa.me links only from a usable phone number and prefills the message", () => {
    const message = copy.whatsappOrderMessage("ANME Trading Group (Demo)", "Rice 25 kg bag");
    expect(message).toBe("Hi ANME Trading Group (Demo), I would like to order Rice 25 kg bag. Is it in stock?");
    const link = whatsappOrderLink("+250 788 123 456", message);
    expect(link).toBe(`https://wa.me/250788123456?text=${encodeURIComponent(message)}`);
    expect(whatsappOrderLink(null, message)).toBeNull();
    expect(whatsappOrderLink("123", message)).toBeNull();
    expect(copy.whatsappOrderMessage("Shop")).toBe("Hi Shop, I would like to place an order.");
  });

  it("builds tel: links only from a usable phone number", () => {
    expect(telLink("+250 788 123 456")).toBe("tel:+250788123456");
    expect(telLink("0788123456")).toBe("tel:+0788123456");
    expect(telLink(null)).toBeNull();
    expect(telLink("12345")).toBeNull();
  });
});

describe("public partner wire schemas", () => {
  it("accept valid partner list and detail payloads", () => {
    expect(partnersResponseSchema.parse({ partners: [partnerSummary] }).partners).toHaveLength(1);
    expect(partnerResponseSchema.parse({ partner: partnerDetail }).partner.products).toHaveLength(3);
  });

  it("reject payloads with the wrong types or missing fields", () => {
    expect(partnersResponseSchema.safeParse({ partners: [{ ...partnerSummary, slug: undefined }] }).success).toBe(false);
    expect(partnersResponseSchema.safeParse({ partners: [{ ...partnerSummary, branches: "none" }] }).success).toBe(false);
    const badProduct = { ...partnerDetail, products: [{ ...partnerDetail.products[0], priceRwf: "32000" }] };
    expect(partnerResponseSchema.safeParse({ partner: badProduct }).success).toBe(false);
    const badStock = {
      ...partnerDetail,
      products: [{ ...partnerDetail.products[0], stockByBranch: { [IDS.branchDowntown]: { currentStock: 1 } } }],
    };
    expect(partnerResponseSchema.safeParse({ partner: badStock }).success).toBe(false);
  });
});

describe("partner directory card", () => {
  it("shows name, location, online-order availability, counts and matching products", () => {
    const html = renderToStaticMarkup(<PartnerCard partner={partnerSummary} />);
    expect(html).toContain("ANME Trading Group (Demo)");
    expect(html).toContain("KN 3 Rd, Kigali");
    expect(html).toContain(copy.card.onlineOpen);
    expect(html).toContain("2 branches");
    expect(html).toContain("3 products");
    expect(html).toContain("Grains &amp; flour");
    expect(html).toContain(copy.card.matchingLabel);
    expect(html).toContain("Rice 25 kg bag");
    expect(html).toContain(viewShop);
    expect(html).toContain('href="/partners/anme-trading-demo"');
    expect(html).not.toContain(copy.card.onlineClosed);
  });

  it("marks a shop that does not take online orders and falls back to a neutral location", () => {
    const html = renderToStaticMarkup(<PartnerCard partner={closedPartnerSummary} />);
    expect(html).toContain("Milk Corner");
    expect(html).toContain(copy.card.onlineClosed);
    expect(html).not.toContain(copy.card.onlineOpen);
    expect(html).toContain(copy.card.noLocation);
    expect(html).toContain("1 branch");
    expect(html).toContain("1 product");
    expect(html).toContain('href="/partners/milk-corner"');
  });

  it("has loading and offline variants", () => {
    const loading = renderToStaticMarkup(<PartnerCard_Loading />);
    expect(loading).toContain('aria-busy="true"');
    const offline = renderToStaticMarkup(<PartnerCard_Offline partner={partnerSummary} />);
    expect(offline).toContain("ANME Trading Group (Demo)");
    expect(offline).toContain(viewShop);
    expect(offline).toContain('href="/partners/anme-trading-demo"');
  });
});

describe("partner profile", () => {
  it("shows real prices in RWF, units, categories and which shops take online orders", () => {
    const html = renderProfile(partnerDetail);
    expect(html).toContain("ANME Trading Group (Demo)");
    expect(html).toContain("KN 3 Rd, Kigali");
    expect(html).toContain(copy.detail.onlineOpen);
    expect(html).toContain(copy.detail.onlineOpenNote);
    expect(html).not.toContain(copy.detail.onlineClosed);
    // Every product with its own till price, unit and stock state.
    expect(html).toContain("Rice 25 kg bag");
    expect(html).toContain("32,000");
    expect(html).toContain("per bag");
    expect(html).toContain("Cooking oil 5 L");
    expect(html).toContain("14,500");
    expect(html).toContain("per bottle");
    expect(html).toContain("Bar soap");
    expect(html).toContain("1,200");
    expect(html).toContain(copy.detail.inStock);
    expect(html).toContain(copy.detail.outOfStock);
    // Branch filter chips + category filter chips.
    expect(html).toContain(copy.filters.allBranches);
    expect(html).toContain("Downtown HQ");
    expect(html).toContain("Remera Branch");
    expect(html).toContain(copy.detail.allCategories);
    expect(html).toContain("Grains &amp; flour");
    expect(html).toContain("Cleaning");
    expect(html).toContain("3 products");
    expect(html).toContain(text(copy.detail.updatedNote));
  });

  it("offers an order-on-WhatsApp link and a call link when the shop accepts online orders", () => {
    const html = renderProfile(partnerDetail);
    const shopOrder = whatsappOrderLink(partnerDetail.phone, copy.whatsappOrderMessage(partnerDetail.name));
    const riceOrder = whatsappOrderLink(partnerDetail.phone, copy.whatsappOrderMessage(partnerDetail.name, "Rice 25 kg bag"));
    expect(shopOrder).not.toBeNull();
    expect(riceOrder).not.toBeNull();
    expect(html).toContain(attr(shopOrder!));
    expect(html).toContain(attr(riceOrder!));
    expect(html).toContain(copy.detail.orderWhatsapp);
    expect(html).toContain(copy.detail.askOnWhatsapp);
    expect(html).toContain('href="tel:+250788123456"');
    expect(html).toContain(copy.detail.callShop);
    // The out-of-stock product has no per-product order button.
    const soapOrder = whatsappOrderLink(partnerDetail.phone, copy.whatsappOrderMessage(partnerDetail.name, "Bar soap"));
    expect(html).not.toContain(attr(soapOrder!));
  });

  it("shows the 'not open yet' notice and no order buttons when online orders are off", () => {
    const html = renderProfile(closedPartnerDetail);
    expect(html).toContain("Milk Corner");
    expect(html).toContain(copy.detail.onlineClosed);
    expect(html).toContain(copy.detail.onlineClosedNote);
    expect(html).not.toContain(copy.detail.onlineOpenNote);
    expect(html).not.toContain(copy.detail.orderWhatsapp);
    expect(html).not.toContain("wa.me");
    expect(html).toContain("Fresh milk 1 L");
    expect(html).toContain("1,500");
    expect(html).toContain(copy.detail.outOfStock);
    expect(html).not.toContain(copy.detail.callShop);
  });

  it("tells the customer to ask at the counter when an online-orders shop published no phone", () => {
    const html = renderProfile({ ...partnerDetail, acceptsOnlineOrders: true, phone: null });
    expect(html).toContain(copy.detail.onlineOpen);
    expect(html).toContain(copy.detail.noPhone);
    expect(html).not.toContain(copy.detail.orderWhatsapp);
    expect(html).not.toContain(copy.detail.askOnWhatsapp);
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain(copy.detail.callShop);
  });

  it("explains an empty catalogue honestly", () => {
    const html = renderToStaticMarkup(
      <PartnerProfileView partner={{ ...closedPartnerDetail, acceptsOnlineOrders: false, products: [] }} />,
    );
    expect(html).toContain(copy.detail.emptyShop);
  });

  it("marks cached data when shown offline (saved notice) and in the header", () => {
    const html = renderToStaticMarkup(<PartnerProfileView partner={partnerDetail} savedNotice />);
    expect(html).toContain(copy.offline.title);
    expect(html).toContain(copy.offline.body);
    const header = renderToStaticMarkup(<PartnerHeader partner={partnerDetail} />);
    expect(header).toContain("ANME Trading Group (Demo)");
    expect(header).toContain(copy.detail.onlineOpen);
    expect(header).toContain(copy.detail.orderWhatsapp);
  });

  it("has loading, offline and error variants", () => {
    expect(renderToStaticMarkup(<PartnerProfile_Loading />)).toContain('aria-busy="true"');
    const offline = renderToStaticMarkup(<PartnerProfile_Offline />);
    expect(offline).toContain(copy.offline.noCache);
    expect(offline).toContain('href="/partners"');
    const notFound = renderToStaticMarkup(<PartnerProfile_Error kind="not_found" />);
    expect(notFound).toContain(copy.errors.notFoundTitle);
    expect(notFound).toContain('href="/partners"');
    const failure = renderToStaticMarkup(<PartnerProfile_Error kind="error" onRetry={() => undefined} />);
    expect(failure).toContain(copy.errors.listTitle);
    expect(failure).toContain(copy.errors.retry);
  });
});

describe("partner search history stays on this device", () => {
  function memoryStorage(): HistoryStorage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: (key) => {
        data.delete(key);
      },
    };
  }

  it("keeps a short deduplicated list in localStorage-like storage only", () => {
    const storage = memoryStorage();
    expect(readPartnerHistory(null)).toEqual([]);
    expect(readPartnerHistory(storage)).toEqual([]);

    pushPartnerHistory(storage, "  Rice  ");
    pushPartnerHistory(storage, "MTN");
    const afterDuplicate = pushPartnerHistory(storage, "rice");
    expect(afterDuplicate).toEqual(["rice", "MTN"]);
    expect(storage.data.get(PARTNER_HISTORY_KEY)).toBe(JSON.stringify(["rice", "MTN"]));

    for (let index = 0; index < PARTNER_HISTORY_LIMIT + 2; index += 1) {
      pushPartnerHistory(storage, `term ${index}`);
    }
    const history = readPartnerHistory(storage);
    expect(history).toHaveLength(PARTNER_HISTORY_LIMIT);
    expect(history[0]).toBe(`term ${PARTNER_HISTORY_LIMIT + 1}`);
    expect(history).not.toContain("term 0");
  });

  it("ignores blank queries, corrupt entries and clears on request", () => {
    const storage = memoryStorage();
    pushPartnerHistory(storage, "   ");
    expect(readPartnerHistory(storage)).toEqual([]);

    storage.setItem(PARTNER_HISTORY_KEY, "{not json");
    expect(readPartnerHistory(storage)).toEqual([]);
    storage.setItem(PARTNER_HISTORY_KEY, JSON.stringify(["", "  rice  ", 42, "RICE", "oil"]));
    expect(readPartnerHistory(storage)).toEqual(["rice", "oil"]);

    clearPartnerHistory(storage);
    expect(readPartnerHistory(storage)).toEqual([]);
    expect(clearPartnerHistory(null)).toBeUndefined();
  });
});

describe("partner branding and kind", () => {
  it("renders the tenant R2 logo when present and falls back cleanly when empty", () => {
    const withLogo = { ...partnerSummary, logoUrl: "https://cdn.example.test/anme.webp" };
    const card = renderToStaticMarkup(<PartnerCard partner={withLogo} />);
    expect(card).toContain('src="https://cdn.example.test/anme.webp"');
    expect(card).toContain('alt="ANME Trading Group (Demo) logo"');
    const profile = renderProfile({ ...partnerDetail, logoUrl: "https://cdn.example.test/anme.webp" });
    expect(profile).toContain('src="https://cdn.example.test/anme.webp"');
    expect(renderToStaticMarkup(<PartnerCard partner={partnerSummary} />)).not.toContain("<img");
  });
});

describe("partners directory results + states", () => {
  it("shows the count line and cards for a search", () => {
    const html = renderToStaticMarkup(
      <PartnersResults partners={[partnerSummary, closedPartnerSummary]} query="flour" savedNotice />,
    );
    expect(html).toContain(copy.list.forQuery("flour", 2));
    expect(html).toContain(copy.offline.title);
    expect(html).toContain("ANME Trading Group (Demo)");
    expect(html).toContain("Milk Corner");
  });

  it("counts all shops when there is no query and handles an empty result", () => {
    expect(renderToStaticMarkup(<PartnersResults partners={[partnerSummary]} query="" />)).toContain("1 partner shop<");
    const empty = renderToStaticMarkup(<PartnersResults partners={[]} query="saffron" />);
    expect(empty).toContain(copy.list.forQuery("saffron", 0));
    expect(empty).toContain("No partner shop matched");
    expect(empty).not.toContain(copy.homeBand.empty);
    const allEmpty = renderToStaticMarkup(<PartnersResults partners={[]} query="" />);
    expect(allEmpty).toContain(copy.homeBand.empty);
  });

  it("has directory loading, offline and error variants", () => {
    expect(renderToStaticMarkup(<PartnersDirectory_Loading />)).toContain('aria-busy="true"');
    const offline = renderToStaticMarkup(<PartnersDirectory_Offline />);
    expect(offline).toContain(copy.offline.noCache);
    const error = renderToStaticMarkup(<PartnersDirectory_Error onRetry={() => undefined} />);
    expect(error).toContain(copy.errors.listTitle);
    expect(error).toContain(copy.errors.retry);
  });
});
