"use client";

import Link from "next/link";
import { usePartners } from "@/api/partners";
import type { PublicPartnerSummary } from "@/api/schemas";
import { Icon } from "@/components/icons";
import {
  PartnerCard,
  PartnerCard_Loading,
  PartnerCard_Offline,
} from "@/components/partners/partner-card";
import { buttonClass } from "@/components/ui";
import { partnersContent } from "@/data/partners";
import { useNearScreen } from "@/lib/use-near-screen";

const copy = partnersContent.homeBand;

function BandShell({
  children,
  busy = false,
  containerRef,
}: {
  children: React.ReactNode;
  busy?: boolean;
  containerRef?: (node: HTMLElement | null) => void;
}) {
  return (
    <section
      ref={containerRef}
      id="partners"
      className="bg-plaster py-16 sm:py-20"
      aria-busy={busy || undefined}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-[24px] border border-line bg-enamel-50 p-6 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-center">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-enamel-700">
                {copy.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
                {copy.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink/75">
                {copy.body}
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <Link href="/partners" className={buttonClass("primary", "md")}>
                  {copy.cta}
                  <Icon name="arrow-right" className="size-4" />
                </Link>
                <Link
                  href="/partners#search"
                  className={buttonClass("secondary", "md")}
                >
                  <Icon name="search" className="size-4" />
                  {copy.secondary}
                </Link>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-muted">
                  {partnersContent.search.hintsLabel}
                </span>
                {partnersContent.searchHints.map((hint) => (
                  <Link
                    key={hint}
                    href={`/partners?q=${encodeURIComponent(hint)}`}
                    className="rounded-full border border-enamel-200 bg-fresh-coat px-2.5 py-1 text-xs font-bold text-enamel-800 transition-colors hover:border-enamel-500"
                  >
                    {hint}
                  </Link>
                ))}
              </div>
            </div>

            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Actual variant, shown when live or cached partner data is available. */
export function HomePartnersView({
  partners,
}: {
  partners: PublicPartnerSummary[];
}) {
  if (partners.length === 0) {
    return (
      <div className="rounded-[18px] border border-dashed border-line-strong bg-fresh-coat/70 px-5 py-8 text-center">
        <p className="text-sm font-bold text-ink">{copy.empty}</p>
        <Link
          href="/partners"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold text-enamel-700 hover:text-enamel-900"
        >
          {copy.cta}
          <Icon name="arrow-right" className="size-4" />
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {partners.slice(0, 3).map((partner) => (
        <PartnerCard key={partner.id} partner={partner} compact />
      ))}
    </div>
  );
}

/** Skeleton variant: three compact cards. */
export function HomePartners_Loading({
  containerRef,
}: {
  containerRef?: (node: HTMLElement | null) => void;
}) {
  return (
    <BandShell busy containerRef={containerRef}>
      <div className="grid gap-3">
        {[0, 1, 2].map((index) => (
          <PartnerCard_Loading key={index} />
        ))}
      </div>
      <span className="sr-only">{copy.loading}</span>
    </BandShell>
  );
}

/** Offline-safe variant: static invitation + any names saved from an earlier visit. */
export function HomePartners_Offline({
  partners = [],
  containerRef,
}: {
  partners?: PublicPartnerSummary[];
  containerRef?: (node: HTMLElement | null) => void;
}) {
  return (
    <BandShell containerRef={containerRef}>
      <div className="grid gap-3">
        <div className="flex items-start gap-2.5 rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-snug text-amber-800">
          <Icon name="wifi-off" className="mt-0.5 size-4 shrink-0" />
          <p>
            Live shop stock needs a connection. Open the directory to see what
            was saved on this device.
          </p>
        </div>
        {partners.slice(0, 3).map((partner) => (
          <PartnerCard_Offline key={partner.id} partner={partner} />
        ))}
        {partners.length === 0 ? (
          <Link
            href="/partners"
            className="flex items-center justify-between gap-3 rounded-[18px] border border-line bg-fresh-coat px-4 py-4 text-left transition-colors hover:border-enamel-500"
          >
            <span>
              <span className="block font-display text-base font-extrabold text-ink">
                {copy.cta}
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-muted">
                {copy.secondary}
              </span>
            </span>
            <Icon
              name="arrow-right"
              className="size-5 shrink-0 text-enamel-700"
            />
          </Link>
        ) : null}
      </div>
    </BandShell>
  );
}

/** Live wrapper used by the home page: waits until scrolled near the viewport. */
export function HomePartners() {
  const { ref: bandRef, seen: bandSeen } = useNearScreen<HTMLElement>();
  const query = usePartners({}, bandSeen);

  if (!bandSeen || query.status === "loading") {
    return <HomePartners_Loading containerRef={bandRef} />;
  }
  if (
    query.data &&
    (query.status === "success" || query.status === "offline")
  ) {
    if (query.status === "offline") {
      return (
        <HomePartners_Offline partners={query.data} containerRef={bandRef} />
      );
    }
    return (
      <BandShell containerRef={bandRef}>
        <HomePartnersView partners={query.data} />
      </BandShell>
    );
  }
  return <HomePartners_Offline containerRef={bandRef} />;
}
