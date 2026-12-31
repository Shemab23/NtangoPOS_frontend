"use client";

// /partners — public directory of listed partner shops. Search by what you
// need (shop, product or category) and opt in to shops that take online orders.
// Every card links to /partners/[slug] with real shelf prices and per-branch stock.

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePartners } from "@/api/partners";
import type { PublicPartnerSummary } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { PartnerCard, PartnerCard_Loading } from "@/components/partners/partner-card";
import { buttonClass, cx } from "@/components/ui";
import { partnersContent } from "@/data/partners";

const copy = partnersContent;

export interface PartnersClientProps {
  initialQuery?: string;
  initialOnlineOnly?: boolean;
}

/** Loading: six skeleton cards in the results grid. */
export function PartnersDirectory_Loading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <PartnerCard_Loading key={index} />
      ))}
      <span className="sr-only">{copy.list.loading}</span>
    </div>
  );
}

/** Offline with nothing saved: honest panel with a retry. */
export function PartnersDirectory_Offline({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="rounded-[20px] border border-amber-200 bg-amber-50 px-5 py-8 text-center" role="status">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-100 text-amber-800">
        <Icon name="wifi-off" className="size-5" />
      </span>
      <h2 className="mt-3 font-display text-xl font-extrabold text-ink">{copy.offline.noCache}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink/70">{copy.offline.body}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {onRetry ? (
          <button type="button" onClick={onRetry} className={buttonClass("primary", "md")}>
            <Icon name="refresh" className="size-4" />
            {copy.offline.retry}
          </button>
        ) : null}
        <Link href="/" className={buttonClass("secondary", "md")}>
          {copy.offline.backHome}
        </Link>
      </div>
    </div>
  );
}

/** Error panel for server-side failures (not offline). */
export function PartnersDirectory_Error({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="rounded-[20px] border border-brick/30 bg-brick-50 px-5 py-8 text-center" role="alert">
      <h2 className="font-display text-xl font-extrabold text-ink">{copy.errors.listTitle}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink/70">{copy.errors.listBody}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={buttonClass("secondary", "md", "mt-5")}>
          <Icon name="refresh" className="size-4" />
          {copy.errors.retry}
        </button>
      ) : null}
    </div>
  );
}

/** The results area (pure): count line + grid. */
export function PartnersResults({
  partners,
  query,
  savedNotice,
}: {
  partners: PublicPartnerSummary[];
  query: string;
  savedNotice?: boolean;
}) {
  const trimmed = query.trim();
  return (
    <div>
      {savedNotice ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-snug text-amber-800">
          <Icon name="wifi-off" className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-extrabold">{copy.offline.title}.</span> {copy.offline.body}
          </span>
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-extrabold text-ink" aria-live="polite">
          {trimmed ? copy.list.forQuery(trimmed, partners.length) : copy.list.all(partners.length)}
        </p>
        <p className="text-xs font-semibold text-muted">Prices are the shop&apos;s own till prices in RWF.</p>
      </div>

      {partners.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-line-strong bg-fresh-coat/70 px-5 py-10 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-ink/5 text-ink/60">
            <Icon name="search" className="size-5" />
          </span>
          <h2 className="mt-3 font-display text-xl font-extrabold text-ink">
            {trimmed ? `No partner shop matched “${trimmed}”.` : copy.homeBand.empty}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Try a simpler word like “flour” or “soap”, or switch off the online-orders filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {partners.map((partner) => (
            <PartnerCard key={partner.id} partner={partner} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Live directory: search form in the deep header band, results below. */
export function PartnersClient({ initialQuery = "", initialOnlineOnly = false }: PartnersClientProps) {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [onlineOnly, setOnlineOnly] = useState(initialOnlineOnly);
  const query = usePartners({ q: submittedQuery, onlineOnly });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(queryInput.trim());
  }

  function clearAll() {
    setQueryInput("");
    setSubmittedQuery("");
    setOnlineOnly(false);
  }

  return (
    <>
      <section className="bg-enamel-900 text-plaster">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">{copy.eyebrow}</p>
          <h1 className="mt-2 max-w-3xl font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] sm:text-5xl">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-plaster/75">{copy.subtitle}</p>

          <form
            id="search"
            role="search"
            onSubmit={onSubmit}
            className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <label htmlFor="partner-search" className="sr-only">
              {copy.search.label}
            </label>
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
              <input
                id="partner-search"
                type="search"
                name="q"
                value={queryInput}
                onChange={(event) => setQueryInput(event.target.value)}
                placeholder={copy.search.placeholder}
                autoComplete="off"
                enterKeyHint="search"
                className="h-13 w-full rounded-full border border-plaster/20 bg-fresh-coat py-3 pl-12 pr-4 text-base font-semibold text-ink placeholder:text-muted/70 focus:outline-none focus-visible:outline-3 focus-visible:outline-amber"
              />
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button type="submit" className={buttonClass("amber", "lg", "px-6")}>
                {copy.search.submit}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={onlineOnly}
                onClick={() => setOnlineOnly((value) => !value)}
                className={cx(
                  "inline-flex h-14 items-center gap-2.5 rounded-full border px-4 text-sm font-bold transition-colors",
                  onlineOnly
                    ? "border-amber bg-amber-100/15 text-amber-200"
                    : "border-plaster/25 bg-plaster/10 text-plaster hover:border-plaster/50",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors",
                    onlineOnly ? "bg-amber" : "bg-plaster/25",
                  )}
                >
                  <span
                    className={cx(
                      "absolute top-0.5 size-5 rounded-full bg-fresh-coat transition-all",
                      onlineOnly ? "left-[18px]" : "left-0.5",
                    )}
                  />
                </span>
                {copy.filters.onlineOnly}
              </button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-plaster/60">{copy.search.hintsLabel}</span>
            {copy.searchHints.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => {
                  setQueryInput(hint);
                  setSubmittedQuery(hint);
                }}
                className="rounded-full border border-plaster/20 bg-plaster/10 px-3 py-1 text-xs font-bold text-plaster/90 transition-colors hover:border-amber hover:text-amber-200"
              >
                {hint}
              </button>
            ))}
            {(submittedQuery || onlineOnly || queryInput) && (
              <button
                type="button"
                onClick={clearAll}
                className="ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-amber-200 underline decoration-amber-200/40 underline-offset-2 hover:text-amber-100"
              >
                <Icon name="close" className="size-3.5" />
                {copy.search.clear}
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {query.status === "loading" ? <PartnersDirectory_Loading /> : null}

        {query.status === "offline" && query.data ? (
          <PartnersResults partners={query.data} query={submittedQuery} savedNotice />
        ) : null}

        {query.status === "offline" && !query.data ? (
          <PartnersDirectory_Offline onRetry={query.refetch} />
        ) : null}

        {query.status === "error" ? <PartnersDirectory_Error onRetry={query.refetch} /> : null}

        {query.status === "success" && query.data ? (
          <PartnersResults partners={query.data} query={submittedQuery} />
        ) : null}
      </section>
    </>
  );
}
