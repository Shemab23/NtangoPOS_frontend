"use client";

// /partners — public directory of listed partner shops. Search covers shop
// names, branch locations and products, and filters can be stacked (online
// orders, in stock, location, shop kind, category). Recent searches live only
// on this device (localStorage), never on the server.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePartners, type PartnerListParams } from "@/api/partners";
import { TENANT_KINDS, type PublicPartnerSummary } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/motion";
import { PartnerCard, PartnerCard_Loading } from "@/components/partners/partner-card";
import { buttonClass, cx } from "@/components/ui";
import { partnersContent } from "@/data/partners";
import {
  clearPartnerHistory,
  defaultHistoryStorage,
  pushPartnerHistory,
  readPartnerHistory,
} from "@/lib/partner-history";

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
  filterNote,
}: {
  partners: PublicPartnerSummary[];
  query: string;
  savedNotice?: boolean;
  filterNote?: string | null;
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
          {filterNote ? (
            <span className="ml-2 font-semibold text-muted">{filterNote}</span>
          ) : null}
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
            Try a shop name, a branch area or a simpler product word like “flour”, or remove a filter.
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

function FilterToggle({
  checked,
  onChange,
  label,
  icon,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  icon: "cloud" | "box";
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={cx(
        "inline-flex h-12 items-center gap-2.5 rounded-full border px-4 text-sm font-bold transition-colors",
        checked
          ? "border-amber bg-amber-100/15 text-amber-200"
          : "border-plaster/25 bg-plaster/10 text-plaster hover:border-plaster/50",
      )}
    >
      <Icon name={icon} className="size-4" />
      {label}
      <span
        aria-hidden="true"
        className={cx(
          "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-amber" : "bg-plaster/25",
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 size-5 rounded-full bg-fresh-coat transition-all",
            checked ? "left-[18px]" : "left-0.5",
          )}
        />
      </span>
    </button>
  );
}

const selectClass =
  "h-12 w-full rounded-[14px] border border-plaster/25 bg-fresh-coat px-3.5 text-sm font-bold text-ink focus:outline-none focus-visible:outline-3 focus-visible:outline-amber";

/** Live directory: search + stacked filters in the deep header band, results below. */
export function PartnersClient({ initialQuery = "", initialOnlineOnly = false }: PartnersClientProps) {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery.trim());
  const [locationInput, setLocationInput] = useState("");
  const [appliedLocation, setAppliedLocation] = useState("");
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(initialOnlineOnly);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [knownCategories, setKnownCategories] = useState<string[]>([]);

  const params = useMemo<PartnerListParams>(
    () => ({
      q: appliedQuery,
      onlineOnly,
      location: appliedLocation,
      category,
      kind,
      inStockOnly,
    }),
    [appliedQuery, onlineOnly, appliedLocation, category, kind, inStockOnly],
  );
  const query = usePartners(params);

  useEffect(() => {
    // History is an on-device convenience read after mount (SSR has no storage).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory(readPartnerHistory(defaultHistoryStorage()));
  }, []);

  useEffect(() => {
    if (!query.data) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKnownCategories((current) => {
      const merged = new Set(current);
      for (const partner of query.data ?? []) {
        for (const name of partner.categories) merged.add(name);
      }
      return merged.size === current.length ? current : Array.from(merged).sort((a, b) => a.localeCompare(b));
    });
  }, [query.data]);

  function remember(text: string) {
    const next = pushPartnerHistory(defaultHistoryStorage(), text);
    if (next.length > 0) setHistory(next);
  }

  function submitSearch(text: string) {
    const trimmed = text.trim();
    setQueryInput(trimmed);
    setAppliedQuery(trimmed);
    if (trimmed) remember(trimmed);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedLocation = locationInput.trim();
    setAppliedLocation(trimmedLocation);
    if (appliedQuery.trim() !== queryInput.trim()) {
      submitSearch(queryInput);
    }
  }

  function applyQueryText(text: string) {
    setQueryInput(text);
  }

  function clearAll() {
    setQueryInput("");
    setAppliedQuery("");
    setLocationInput("");
    setAppliedLocation("");
    setKind("");
    setCategory("");
    setOnlineOnly(false);
    setInStockOnly(false);
  }

  const activeChips: Array<{ id: string; label: string; remove: () => void }> = [];
  if (appliedQuery) activeChips.push({ id: "q", label: `“${appliedQuery}”`, remove: () => submitSearch("") });
  if (appliedLocation) {
    activeChips.push({
      id: "location",
      label: `Location: ${appliedLocation}`,
      remove: () => {
        setLocationInput("");
        setAppliedLocation("");
      },
    });
  }
  if (kind) {
    activeChips.push({
      id: "kind",
      label: `Kind: ${copy.kinds[kind] ?? kind}`,
      remove: () => setKind(""),
    });
  }
  if (category) activeChips.push({ id: "category", label: `Category: ${category}`, remove: () => setCategory("") });
  if (onlineOnly) activeChips.push({ id: "online", label: copy.filters.onlineOnly, remove: () => setOnlineOnly(false) });
  if (inStockOnly) activeChips.push({ id: "stock", label: copy.filters.inStockOnly, remove: () => setInStockOnly(false) });

  const filterNote =
    activeChips.length > 0 ? `${activeChips.length} filter${activeChips.length === 1 ? "" : "s"} active` : null;

  return (
    <>
      <section className="bg-enamel-900 text-plaster">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">{copy.eyebrow}</p>
          <h1 className="mt-2 max-w-3xl font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] sm:text-5xl">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-plaster/75">{copy.subtitle}</p>

          <form id="search" role="search" onSubmit={onSubmit} className="mt-7 flex flex-col gap-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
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
                  onChange={(event) => applyQueryText(event.target.value)}
                  placeholder={copy.search.placeholder}
                  autoComplete="off"
                  enterKeyHint="search"
                  className="h-13 w-full rounded-full border border-plaster/20 bg-fresh-coat py-3 pl-12 pr-4 text-base font-semibold text-ink placeholder:text-muted/70 focus:outline-none focus-visible:outline-3 focus-visible:outline-amber"
                />
              </div>
              <button type="submit" className={buttonClass("amber", "lg", "px-6")}>
                {copy.search.submit}
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
              <label className="block">
                <span className="sr-only">{copy.filters.locationLabel}</span>
                <input
                  id="partner-location"
                  type="search"
                  name="location"
                  value={locationInput}
                  onChange={(event) => setLocationInput(event.target.value)}
                  placeholder={copy.filters.locationPlaceholder}
                  autoComplete="off"
                  className="h-12 w-full rounded-[14px] border border-plaster/25 bg-fresh-coat px-3.5 text-sm font-semibold text-ink placeholder:text-muted/70 focus:outline-none focus-visible:outline-3 focus-visible:outline-amber"
                />
              </label>
              <label className="block">
                <span className="sr-only">{copy.filters.kindLabel}</span>
                <select
                  id="partner-kind"
                  name="kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                  className={selectClass}
                >
                  <option value="">{copy.filters.allKinds}</option>
                  {TENANT_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {copy.kinds[value] ?? value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="sr-only">{copy.filters.categoryLabel}</span>
                <select
                  id="partner-category"
                  name="category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className={selectClass}
                >
                  <option value="">{copy.filters.allCategories}</option>
                  {knownCategories.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <FilterToggle
                checked={inStockOnly}
                onChange={() => setInStockOnly((value) => !value)}
                label={copy.filters.inStockOnly}
                icon="box"
              />
              <FilterToggle
                checked={onlineOnly}
                onChange={() => setOnlineOnly((value) => !value)}
                label={copy.filters.onlineOnly}
                icon="cloud"
              />
              {activeChips.length > 0 ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-xs font-extrabold text-amber-200 underline decoration-amber-200/40 underline-offset-2 hover:text-amber-100"
                >
                  <Icon name="close" className="size-3.5" />
                  {copy.search.clear}
                </button>
              ) : null}
            </div>
          </form>

          {activeChips.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-1.5" aria-label={copy.filters.activeLabel}>
              {activeChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.remove}
                  aria-label={copy.filters.removeFilter(chip.label)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber/60 bg-amber-100/15 px-3 py-1 text-xs font-bold text-amber-100 transition-colors hover:border-amber"
                >
                  {chip.label}
                  <Icon name="close" className="size-3.5" />
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-plaster/60">{copy.search.hintsLabel}</span>
            {copy.searchHints.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => submitSearch(hint)}
                className="rounded-full border border-plaster/20 bg-plaster/10 px-3 py-1 text-xs font-bold text-plaster/90 transition-colors hover:border-amber hover:text-amber-200"
              >
                {hint}
              </button>
            ))}
          </div>

          {history.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-plaster/60">{copy.search.recentLabel}:</span>
              {history.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => submitSearch(item)}
                  className="inline-flex items-center gap-1 rounded-full border border-amber/50 bg-amber-100/10 px-3 py-1 text-xs font-bold text-amber-100 transition-colors hover:border-amber"
                >
                  <Icon name="clock" className="size-3.5" />
                  {item}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  clearPartnerHistory(defaultHistoryStorage());
                  setHistory([]);
                }}
                className="ml-1 text-xs font-bold text-plaster/60 underline decoration-plaster/30 underline-offset-2 hover:text-plaster"
              >
                {copy.search.clearRecent}
              </button>
              <span className="text-[11px] font-semibold text-plaster/45">{copy.search.historyNote}</span>
            </div>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {query.status === "loading" ? <PartnersDirectory_Loading /> : null}

        {query.status === "offline" && query.data ? (
          <PartnersResults partners={query.data} query={appliedQuery} savedNotice filterNote={filterNote} />
        ) : null}

        {query.status === "offline" && !query.data ? (
          <PartnersDirectory_Offline onRetry={query.refetch} />
        ) : null}

        {query.status === "error" ? <PartnersDirectory_Error onRetry={query.refetch} /> : null}

        {query.status === "success" && query.data ? (
          <Reveal>
            <PartnersResults partners={query.data} query={appliedQuery} filterNote={filterNote} />
          </Reveal>
        ) : null}
      </section>
    </>
  );
}
