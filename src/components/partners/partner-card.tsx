import Link from "next/link";
import type { PublicPartnerSummary } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { partnersContent } from "@/data/partners";
import { partnerLocation } from "@/lib/partners";

const copy = partnersContent.card;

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

/** One listed partner shop: real counts, branch names, and whether it takes online orders. */
export function PartnerCard({ partner, compact = false }: { partner: PublicPartnerSummary; compact?: boolean }) {
  const branches = partner.branches;
  return (
    <article
      className={cx(
        "flex h-full flex-col rounded-[20px] border border-line bg-fresh-coat p-5",
        !compact && "sm:p-6",
      )}
    >
      <div className="flex items-start gap-3.5">
        {partner.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={partner.logoUrl}
            alt={`${partner.name} logo`}
            loading="lazy"
            className="size-12 shrink-0 rounded-[14px] border border-line bg-fresh-coat object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-enamel-100 font-display text-base font-extrabold text-enamel-800"
          >
            {initialsFor(partner.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-extrabold leading-tight tracking-[-0.015em] text-ink">
            <Link href={`/partners/${encodeURIComponent(partner.slug)}`} className="hover:text-enamel-700">
              {partner.name}
            </Link>
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Icon name="branch" className="size-3.5 shrink-0" />
            <span className="truncate">{partnerLocation(partner, copy.noLocation)}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-enamel-50 px-2.5 py-1 text-[11px] font-extrabold text-enamel-800">
          <Icon name="tag" className="size-3.5" />
          {partnersContent.kinds[partner.kind] ?? partner.kind}
        </span>
        {partner.acceptsOnlineOrders ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-enamel-100 px-2.5 py-1 text-[11px] font-extrabold text-enamel-800">
            <Icon name="check" className="size-3.5" />
            {copy.onlineOpen}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/5 px-2.5 py-1 text-[11px] font-extrabold text-ink/70">
            <Icon name="home" className="size-3.5" />
            {copy.onlineClosed}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
          <Icon name="tag" className="size-3.5" />
          {copy.products(partner.productCount)}
        </span>
        {partner.inStockProductCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-enamel-100 px-2.5 py-1 text-[11px] font-extrabold text-enamel-800">
            <Icon name="check" className="size-3.5" />
            {copy.inStock(partner.inStockProductCount)}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/5 px-2.5 py-1 text-[11px] font-extrabold text-ink/70">
          <Icon name="branch" className="size-3.5" />
          {copy.branches(branches.length)}
        </span>
      </div>

      {branches.length > 0 ? (
        <p className="mt-3 line-clamp-2 text-xs font-semibold leading-relaxed text-muted">
          {branches
            .map((branch) => (branch.location ? `${branch.name} (${branch.location})` : branch.name))
            .join(" · ")}
        </p>
      ) : (
        <p className="mt-3 text-xs font-semibold text-muted">{copy.noBranches}</p>
      )}

      {partner.matchingProducts.length > 0 ? (
        <p className="mt-3 rounded-[12px] bg-amber-50 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-800">
          <span className="font-extrabold">{copy.matchingLabel}</span> {partner.matchingProducts.join(", ")}
        </p>
      ) : null}

      {partner.categories.length > 0 && !compact ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {partner.categories.slice(0, 4).map((category) => (
            <span
              key={category}
              className="rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted"
            >
              {category}
            </span>
          ))}
          {partner.categories.length > 4 ? (
            <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted">
              +{partner.categories.length - 4}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-auto pt-4">
        <Link
          href={`/partners/${encodeURIComponent(partner.slug)}`}
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-enamel-700 transition-colors hover:text-enamel-900"
        >
          {copy.viewShop}
          <Icon name="arrow-right" className="size-4" />
        </Link>
      </div>
    </article>
  );
}

/** Skeleton card with the same footprint. */
export function PartnerCard_Loading() {
  return (
    <div className="flex h-full flex-col rounded-[20px] border border-line bg-fresh-coat p-5 sm:p-6" aria-busy="true">
      <div className="flex items-start gap-3.5">
        <div className="skeleton size-12 shrink-0 rounded-[14px]" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-5 w-3/4 rounded-full" />
          <div className="skeleton h-3.5 w-1/2 rounded-full" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        <div className="skeleton h-7 w-32 rounded-full" />
        <div className="skeleton h-7 w-24 rounded-full" />
        <div className="skeleton h-7 w-24 rounded-full" />
      </div>
      <div className="mt-4 skeleton h-3.5 w-full rounded-full" />
      <div className="mt-2 skeleton h-3.5 w-2/3 rounded-full" />
      <div className="mt-5 skeleton h-4 w-36 rounded-full" />
      <span className="sr-only">Loading shop</span>
    </div>
  );
}

/** Offline-safe minimal card: just name, place and the link (works without live stats). */
export function PartnerCard_Offline({ partner }: { partner: PublicPartnerSummary }) {
  return (
    <article className="flex items-center justify-between gap-3 rounded-[20px] border border-line bg-fresh-coat p-4">
      <div className="min-w-0">
        <h3 className="truncate font-display text-base font-extrabold leading-tight text-ink">{partner.name}</h3>
        <p className="mt-0.5 truncate text-xs font-semibold text-muted">
          {partnerLocation(partner, copy.noLocation)}
          {partner.acceptsOnlineOrders ? ` · ${copy.onlineOpen}` : ""}
        </p>
      </div>
      <Link
        href={`/partners/${encodeURIComponent(partner.slug)}`}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-fresh-coat px-3.5 text-xs font-extrabold text-ink transition-colors hover:border-ink"
      >
        {copy.viewShop}
        <Icon name="arrow-right" className="size-3.5" />
      </Link>
    </article>
  );
}
