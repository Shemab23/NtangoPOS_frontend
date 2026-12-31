"use client";

// /partners/[slug] — one partner shop: real shelf prices, branch filter,
// category filter, in-shop search, stock state per branch, and whether the
// shop accepts online orders (with WhatsApp / call actions when it does).

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePartner } from "@/api/partners";
import type { PublicPartnerDetail, PublicPartnerProduct } from "@/api/schemas";
import { Icon, ProductGlyph } from "@/components/icons";
import { resolveProductGlyph } from "@/data/product-icons";
import { buttonClass, cx } from "@/components/ui";
import { partnersContent } from "@/data/partners";
import { formatRwf } from "@/lib/money";
import {
  categoriesWithStock,
  countInStock,
  filterPartnerProducts,
  formatStockQuantity,
  partnerLocation,
  productStockState,
  telLink,
  whatsappOrderLink,
  type PartnerStockState,
} from "@/lib/partners";

const copy = partnersContent;

function initialsFor(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "S";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function stockBadge(
  product: PublicPartnerProduct,
  branch: { id: string; name: string } | null,
  branchCount: number,
): {
  state: PartnerStockState;
  label: string;
  countLabel: string | null;
  tone: "in" | "out";
} {
  const state = productStockState(product, branch?.id ?? null);
  if (branch) {
    const entry = product.stockByBranch[branch.id];
    const quantity = entry ? formatStockQuantity(entry.currentStock) : "0";
    if (state === "in") {
      return {
        state,
        label: copy.detail.inStockHere,
        countLabel: copy.detail.stockAtBranch(quantity, product.unitLabel),
        tone: "in",
      };
    }
    return {
      state,
      label: copy.detail.outOfStockHere,
      countLabel: null,
      tone: "out",
    };
  }
  if (state === "in") {
    const available = Object.values(product.stockByBranch).filter(
      (entry) => entry.inStock,
    ).length;
    return {
      state,
      label: copy.detail.inStock,
      countLabel:
        branchCount > 0
          ? `at ${available} of ${branchCount} ${branchCount === 1 ? "branch" : "branches"}`
          : null,
      tone: "in",
    };
  }
  return {
    state,
    label: copy.detail.outOfStock,
    countLabel: null,
    tone: "out",
  };
}

function ProductCard({
  product,
  partner,
  branch,
}: {
  product: PublicPartnerProduct;
  partner: PublicPartnerDetail;
  branch: { id: string; name: string } | null;
}) {
  const badge = stockBadge(product, branch, partner.branches.length);
  // Per-product ordering only where the product is actually on the shelf;
  // the header still offers the shop-wide WhatsApp / call actions.
  const whatsapp =
    partner.acceptsOnlineOrders && partner.phone && badge.tone === "in"
      ? whatsappOrderLink(
          partner.phone,
          copy.whatsappOrderMessage(partner.name, product.name),
        )
      : null;

  return (
    <article className="flex h-full flex-col rounded-[20px] border border-line bg-fresh-coat p-5">
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-[13px] border border-enamel-100 bg-enamel-50 text-enamel-700"
        >
          <ProductGlyph glyph={resolveGlyph(product.name)} className="size-6" />
        </span>
        <span
          className={cx(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold leading-none",
            badge.tone === "in"
              ? "bg-enamel-100 text-enamel-800"
              : "bg-ink/5 text-ink/60",
          )}
        >
          <Icon
            name={badge.tone === "in" ? "check" : "close"}
            className="size-3.5"
          />
          {badge.label}
        </span>
      </div>

      <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
        {product.categoryName ?? "Uncategorised"}
      </p>
      <h3 className="mt-1 font-display text-lg font-extrabold leading-tight tracking-[-0.015em] text-ink">
        {product.name}
      </h3>

      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="font-display text-[26px] font-extrabold leading-none tracking-[-0.03em] text-ink">
          {formatRwf(product.priceRwf)}
          <span className="ml-1 font-body text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
            RWF
          </span>
        </p>
        <p className="text-xs font-bold text-muted">
          {copy.detail.perUnit(product.unitLabel)}
        </p>
      </div>

      {badge.countLabel ? (
        <p className="mt-2 text-xs font-semibold text-muted">
          {badge.countLabel}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="text-[11px] font-semibold text-muted">
          {copy.detail.priceLabel}
        </span>
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-enamel-200 bg-enamel-50 px-3 py-1.5 text-xs font-extrabold text-enamel-800 transition-colors hover:border-enamel-500"
          >
            <Icon name="chat" className="size-3.5" />
            {copy.detail.askOnWhatsapp}
          </a>
        ) : null}
      </div>
    </article>
  );
}

function resolveGlyph(name: string) {
  return resolveProductGlyph(null, name);
}

/** Header block: shop identity + online-order state and actions. */
export function PartnerHeader({ partner }: { partner: PublicPartnerDetail }) {
  const location = partnerLocation(partner, copy.card.noLocation);
  const whatsapp = partner.acceptsOnlineOrders
    ? whatsappOrderLink(partner.phone, copy.whatsappOrderMessage(partner.name))
    : null;
  const tel = telLink(partner.phone);

  return (
    <header className="relative overflow-hidden rounded-[24px] bg-enamel-900 p-6 text-plaster sm:p-8">
      <div
        aria-hidden="true"
        className="absolute -right-16 -top-20 size-64 rounded-full bg-enamel-700/45 blur-3xl"
      />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-start gap-4">
            {partner.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={partner.logoUrl}
                alt={`${partner.name} logo`}
                className="size-14 shrink-0 rounded-[16px] border border-plaster/20 bg-fresh-coat object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="grid size-14 shrink-0 place-items-center rounded-[16px] bg-amber font-display text-lg font-extrabold text-ink"
              >
                {initialsFor(partner.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">
                {copy.eyebrow} · {copy.kinds[partner.kind] ?? partner.kind}
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold leading-[0.98] tracking-[-0.03em] sm:text-4xl">
                {partner.name}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-plaster/75">
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="branch" className="size-4" />
                  {location}
                </span>
                {partner.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="phone" className="size-4" />
                    {partner.phone}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold",
                partner.acceptsOnlineOrders
                  ? "bg-amber text-ink"
                  : "border border-plaster/20 bg-plaster/10 text-plaster/80",
              )}
            >
              <Icon
                name={partner.acceptsOnlineOrders ? "check" : "home"}
                className="size-3.5"
              />
              {partner.acceptsOnlineOrders
                ? copy.detail.onlineOpen
                : copy.detail.onlineClosed}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-plaster/20 bg-plaster/10 px-3 py-1.5 text-xs font-extrabold text-plaster/85">
              <Icon name="branch" className="size-3.5" />
              {copy.card.branches(partner.branches.length)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-plaster/20 bg-plaster/10 px-3 py-1.5 text-xs font-extrabold text-plaster/85">
              <Icon name="tag" className="size-3.5" />
              {copy.card.products(partner.productCount)}
            </span>
          </div>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-plaster/75">
            {partner.acceptsOnlineOrders
              ? copy.detail.onlineOpenNote
              : copy.detail.onlineClosedNote}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
          {partner.acceptsOnlineOrders ? (
            whatsapp ? (
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("amber", "lg", "px-6")}
              >
                <Icon name="chat" className="size-5" />
                {copy.detail.orderWhatsapp}
              </a>
            ) : (
              <p className="max-w-[220px] text-xs font-semibold leading-snug text-plaster/60">
                {copy.detail.noPhone}
              </p>
            )
          ) : null}
          {tel ? (
            <a
              href={tel}
              className={buttonClass(
                "secondary",
                "lg",
                "overlay-glass border-plaster/30",
              )}
            >
              <Icon name="phone" className="size-5" />
              {copy.detail.callShop}
            </a>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export interface PartnerProfileViewProps {
  partner: PublicPartnerDetail;
  savedNotice?: boolean;
}

/** Catalogue view (pure): filters + product grid. */
export function PartnerProfileView({
  partner,
  savedNotice = false,
}: PartnerProfileViewProps) {
  const [branchId, setBranchId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const selectedBranch = branchId
    ? (partner.branches.find((branch) => branch.id === branchId) ?? null)
    : null;

  const availableCategories = useMemo(
    () => categoriesWithStock(partner, partner.products, branchId),
    [partner, branchId],
  );

  const filtered = useMemo(
    () =>
      filterPartnerProducts(partner.products, { branchId, categoryId, query }),
    [partner.products, branchId, categoryId, query],
  );

  const inStockCount = countInStock(partner.products, branchId);
  const activeFilters = Boolean(branchId || categoryId || query.trim());

  function clearFilters() {
    setBranchId(null);
    setCategoryId(null);
    setQuery("");
  }

  return (
    <div>
      {savedNotice ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-snug text-amber-800">
          <Icon name="wifi-off" className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-extrabold">{copy.offline.title}.</span>{" "}
            {copy.offline.body}
          </span>
        </div>
      ) : null}

      {/* Branch filter */}
      <section aria-labelledby="branch-filter-title" className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="branch-filter-title"
            className="text-sm font-extrabold uppercase tracking-[0.1em] text-ink"
          >
            {copy.detail.branchTitle}
          </h2>
          <p className="text-xs font-semibold text-muted">
            {copy.detail.branchHint}
          </p>
        </div>
        <div className="no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
          <button
            type="button"
            aria-pressed={branchId === null}
            onClick={() => setBranchId(null)}
            className={cx(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors",
              branchId === null
                ? "border-ink bg-ink text-plaster"
                : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
            )}
          >
            {copy.filters.allBranches}
          </button>
          {partner.branches.map((branch) => {
            const active = branchId === branch.id;
            const count = countInStock(partner.products, branch.id);
            return (
              <button
                key={branch.id}
                type="button"
                aria-pressed={active}
                onClick={() => setBranchId(active ? null : branch.id)}
                className={cx(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors",
                  active
                    ? "border-ink bg-ink text-plaster"
                    : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                )}
              >
                <span>{branch.name}</span>
                <span
                  className={cx(
                    "rounded-full px-2 py-0.5 text-[11px] font-extrabold",
                    active
                      ? "bg-plaster/15 text-plaster"
                      : "bg-enamel-100 text-enamel-800",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Category + in-shop search */}
      <section aria-labelledby="product-filter-title" className="mt-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2
              id="product-filter-title"
              className="text-sm font-extrabold uppercase tracking-[0.1em] text-ink"
            >
              {copy.detail.categoryTitle}
            </h2>
            <div className="no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                aria-pressed={categoryId === null}
                onClick={() => setCategoryId(null)}
                className={cx(
                  "inline-flex h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-bold transition-colors",
                  categoryId === null
                    ? "border-enamel-500 bg-enamel-50 text-enamel-800"
                    : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                )}
              >
                {copy.detail.allCategories}
              </button>
              {availableCategories.map((category) => {
                const active = categoryId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategoryId(active ? null : category.id)}
                    className={cx(
                      "inline-flex h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-bold transition-colors",
                      active
                        ? "border-enamel-500 bg-enamel-50 text-enamel-800"
                        : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                    )}
                  >
                    {category.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full lg:max-w-xs">
            <label htmlFor="in-shop-search" className="sr-only">
              {copy.detail.searchLabel}
            </label>
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              />
              <input
                id="in-shop-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.detail.searchPlaceholder}
                autoComplete="off"
                className="h-11 w-full rounded-full border border-line-strong bg-fresh-coat pl-10 pr-4 text-sm font-semibold text-ink placeholder:text-muted/70 focus:border-enamel-green focus:outline-none focus-visible:outline-3 focus-visible:outline-enamel-green"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Results */}
      <section aria-labelledby="products-title" className="mt-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="products-title"
              className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink"
            >
              {copy.detail.productTitle}
            </h2>
            <p
              className="mt-1 text-sm font-bold text-enamel-700"
              aria-live="polite"
            >
              {selectedBranch
                ? copy.detail.resultsBranch(
                    filtered.length,
                    selectedBranch.name,
                  )
                : copy.detail.resultsAll(filtered.length)}
              <span className="ml-2 font-semibold text-muted">
                ·{" "}
                {copy.detail
                  .resultsAll(inStockCount)
                  .replace(
                    ` ${inStockCount === 1 ? "product" : "products"}`,
                    "",
                  )}{" "}
                in stock
                {selectedBranch ? "" : " somewhere"}
              </span>
            </p>
          </div>
          {activeFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-fresh-coat px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:border-ink"
            >
              <Icon name="close" className="size-3.5" />
              Clear filters
            </button>
          ) : null}
        </div>
        {selectedBranch ? (
          <p className="mt-1.5 text-xs font-semibold text-muted">
            {copy.detail.filterNote(selectedBranch.name)}
          </p>
        ) : null}

        {partner.products.length === 0 ? (
          <div className="mt-5 rounded-[20px] border border-dashed border-line-strong bg-fresh-coat/70 px-5 py-10 text-center">
            <p className="text-sm font-bold text-ink">
              {copy.detail.emptyShop}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-5 rounded-[20px] border border-dashed border-line-strong bg-fresh-coat/70 px-5 py-10 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-ink/5 text-ink/60">
              <Icon name="search" className="size-5" />
            </span>
            <h3 className="mt-3 font-display text-xl font-extrabold text-ink">
              {copy.detail.noProducts}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              {copy.detail.noProductsHint}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className={buttonClass("secondary", "md", "mt-4")}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                partner={partner}
                branch={selectedBranch}
              />
            ))}
          </div>
        )}

        <p className="mt-6 text-xs font-semibold text-muted">
          {copy.detail.updatedNote}
        </p>
      </section>
    </div>
  );
}

/** Skeleton for the whole partner profile. */
export function PartnerProfile_Loading() {
  return (
    <div
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
      aria-busy="true"
    >
      <div className="skeleton h-5 w-40 rounded-full" />
      <div className="mt-4 h-[300px] animate-pulse rounded-[24px] bg-enamel-900/90" />
      <div className="mt-7 flex gap-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="skeleton h-11 w-32 rounded-full" />
        ))}
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="rounded-[20px] border border-line bg-fresh-coat p-5"
          >
            <div className="flex items-start justify-between">
              <div className="skeleton size-11 rounded-[13px]" />
              <div className="skeleton h-7 w-24 rounded-full" />
            </div>
            <div className="mt-4 skeleton h-3 w-24 rounded-full" />
            <div className="mt-2 skeleton h-5 w-3/4 rounded-full" />
            <div className="mt-4 skeleton h-7 w-32 rounded-full" />
            <div className="mt-3 skeleton h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading partner shop</span>
    </div>
  );
}

/** Offline with no saved copy. */
export function PartnerProfile_Offline({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6" role="status">
      <div className="rounded-[20px] border border-amber-200 bg-amber-50 px-5 py-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-100 text-amber-800">
          <Icon name="wifi-off" className="size-5" />
        </span>
        <h2 className="mt-3 font-display text-xl font-extrabold text-ink">
          {copy.offline.noCache}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink/70">
          {copy.offline.body}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={buttonClass("primary", "md")}
            >
              <Icon name="refresh" className="size-4" />
              {copy.offline.retry}
            </button>
          ) : null}
          <Link href="/partners" className={buttonClass("secondary", "md")}>
            {copy.detail.back}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Error panels: not found vs generic. */
export function PartnerProfile_Error({
  kind,
  onRetry,
}: {
  kind: "not_found" | "error";
  onRetry?: () => void;
}) {
  const notFound = kind === "not_found";
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6" role="alert">
      <div className="rounded-[20px] border border-brick/30 bg-brick-50 px-5 py-8 text-center">
        <h2 className="font-display text-2xl font-extrabold text-ink">
          {notFound ? copy.errors.notFoundTitle : copy.errors.listTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink/70">
          {notFound ? copy.errors.notFoundBody : copy.errors.listBody}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {!notFound && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={buttonClass("primary", "md")}
            >
              <Icon name="refresh" className="size-4" />
              {copy.errors.retry}
            </button>
          ) : null}
          <Link href="/partners" className={buttonClass("secondary", "md")}>
            {copy.detail.back}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PartnerProfile({
  slug,
  initialPartner = null,
}: {
  slug: string;
  initialPartner?: PublicPartnerDetail | null;
}) {
  const query = usePartner(slug);
  const partner = query.data ?? initialPartner;

  if (!partner && query.status === "loading") return <PartnerProfile_Loading />;

  if (partner && (query.status === "success" || query.status === "loading")) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <BackLink />
        <PartnerHeader partner={partner} />
        <PartnerProfileView partner={partner} />
      </div>
    );
  }

  if (query.status === "offline") {
    if (partner) {
      return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <BackLink />
          <PartnerHeader partner={partner} />
          <PartnerProfileView partner={partner} savedNotice />
        </div>
      );
    }
    return (
      <div className="pt-2">
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <BackLink />
        </div>
        <PartnerProfile_Offline onRetry={query.refetch} />
      </div>
    );
  }

  const notFound =
    query.error?.status === 404 || query.error?.code === "NOT_FOUND";
  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <BackLink />
      </div>
      <PartnerProfile_Error
        kind={notFound ? "not_found" : "error"}
        onRetry={query.refetch}
      />
    </>
  );
}

function BackLink() {
  return (
    <Link
      href="/partners"
      className="inline-flex h-10 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-ink transition-colors hover:text-enamel-700"
    >
      <Icon name="chevron-left" className="size-5" />
      {copy.detail.back}
    </Link>
  );
}
