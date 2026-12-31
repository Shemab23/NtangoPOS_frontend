import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass, cx } from "@/lib/ui-classes";
import { homeHero, homePreview } from "@/data/home";

function PreviewCard({ className }: { className?: string }) {
  const p = homePreview;
  return (
    <aside
      aria-label={p.label}
      className={cx(
        "w-full max-w-[380px] rounded-[20px] border border-plaster/20 bg-fresh-coat/95 p-4 text-ink shadow-[0_24px_60px_rgba(6,40,26,0.4)] backdrop-blur sm:p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
            {p.label}
          </p>
          <p className="truncate text-xs font-bold text-ink/80">{p.shop}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          {p.badges.map((badge) => (
            <span
              key={badge.id}
              className={cx(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold leading-none",
                badge.tone === "amber"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-enamel-100 text-enamel-700",
              )}
            >
              <Icon
                name={badge.id === "offline" ? "wifi-off" : "qr"}
                className="size-3"
              />
              {badge.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-[14px] border border-line bg-plaster/70 p-3.5">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">
          {p.saleTitle}
        </p>
        <ul className="mt-2.5 space-y-2">
          {p.lines.map((line) => (
            <li
              key={line.id}
              className="flex items-baseline justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">
                  {line.name}
                </p>
                <p className="text-xs text-muted">{line.meta}</p>
              </div>
              <p className="tnum shrink-0 text-sm font-extrabold text-ink">
                {line.amount}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-3 border-t border-dashed border-line-strong pt-3">
          <div className="flex items-end justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">
              {p.shownTotalLabel}
            </p>
            <p className="font-display text-[28px] font-extrabold leading-none tracking-[-0.03em] text-ink">
              {p.shownTotal}
              <span className="ml-1 font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">
                {p.currency}
              </span>
            </p>
          </div>
          <p className="mt-1 text-[11px] text-muted">{p.roundNote}</p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <div
          className="inline-flex rounded-full border border-line bg-plaster p-1"
          aria-hidden="true"
        >
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-muted">
            <Icon name="cash" className="size-3.5" />
            {p.paymentRow.cashLabel}
          </span>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-enamel-green px-3 text-xs font-bold text-plaster">
            <Icon name="qr" className="size-3.5" />
            {p.paymentRow.ussdLabel}
          </span>
        </div>
        <p className="text-[11px] font-semibold text-muted">
          {p.sampleCaption}
        </p>
      </div>
    </aside>
  );
}

/** Home hero: large shop photo behind everything, copy and buttons overlaid on a calm scrim. */
export function HomeHero() {
  const hero = homeHero;
  return (
    <section className="relative isolate overflow-hidden bg-enamel-900 text-plaster">
      <Image
        src={hero.image.srcBetter ?? hero.image.src}
        alt={hero.image.alt}
        fill
        preload
        unoptimized
        sizes="100vw"
        className="object-cover object-[72%_center]"
      />
      {/* Layered scrims: left-to-right for desktop copy, bottom-up for phone copy. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-ink/10 opacity-70"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-ink/30"
      />

      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:gap-8 lg:pb-28 lg:pt-24">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border border-plaster/25 bg-plaster/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-200 backdrop-blur">
            <Icon name="spark" className="size-3.5" />
            {hero.eyebrow}
          </p>
          <h1 className="mt-5 max-w-[15ch] font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.04em] text-plaster sm:text-6xl lg:text-[68px]">
            {hero.headline}
          </h1>
          <p className="mt-5 max-w-xl text-base font-medium leading-relaxed text-plaster/85 sm:text-lg">
            {hero.subheadline}
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href={hero.primaryAction.href}
              className={buttonClass(
                "primary",
                "lg",
                "bg-enamel-500 hover:bg-enamel-600",
              )}
            >
              {hero.primaryAction.label}
            </Link>
            <a
              href={hero.secondaryAction.href}
              className={buttonClass(
                "secondary",
                "lg",
                "overlay-glass border-plaster/30",
              )}
            >
              {hero.secondaryAction.label}
            </a>
          </div>

          <p className="mt-5 max-w-xl text-xs font-semibold leading-relaxed text-plaster/70 sm:text-sm">
            {hero.trustLine}
          </p>

          <p className="mt-5 text-sm font-bold">
            <Link
              href="/partners"
              className="inline-flex items-center gap-1.5 text-amber-200 underline decoration-amber-200/40 decoration-2 underline-offset-4 transition-colors hover:text-amber-100"
            >
              Looking for a shop? Browse partner shops &amp; shelf prices
              <Icon name="arrow-right" className="size-4" />
            </Link>
          </p>
        </div>

        <div className="flex justify-start lg:justify-end">
          <PreviewCard />
        </div>
      </div>
    </section>
  );
}

/** Loading variant: same footprint, skeleton bars on the deep enamel ground. */
export function HomeHero_Loading() {
  return (
    <section
      className="relative overflow-hidden bg-enamel-900 text-plaster"
      aria-busy="true"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:pb-28 lg:pt-24">
        <div className="flex flex-col gap-4">
          <div className="h-7 w-48 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-14 w-[92%] animate-pulse rounded-[14px] bg-plaster/15 sm:h-16" />
          <div className="h-14 w-[70%] animate-pulse rounded-[14px] bg-plaster/15 sm:h-16" />
          <div className="mt-2 h-4 w-full max-w-lg animate-pulse rounded-full bg-plaster/10" />
          <div className="h-4 w-[85%] max-w-md animate-pulse rounded-full bg-plaster/10" />
          <div className="mt-3 flex flex-wrap gap-3">
            <div className="h-14 w-56 animate-pulse rounded-full bg-plaster/15" />
            <div className="h-14 w-56 animate-pulse rounded-full bg-plaster/10" />
          </div>
          <div className="mt-2 h-4 w-72 animate-pulse rounded-full bg-plaster/10" />
        </div>
        <div className="flex justify-start lg:justify-end">
          <div className="h-[330px] w-full max-w-[380px] animate-pulse rounded-[20px] bg-fresh-coat/20" />
        </div>
      </div>
      <span className="sr-only">Loading the till preview</span>
    </section>
  );
}

/** Offline-safe hero: no background photo, same copy and preview on a deep enamel ground. */
export function HomeHero_Offline() {
  const hero = homeHero;
  return (
    <section className="relative overflow-hidden bg-enamel-900 text-plaster">
      <div
        aria-hidden="true"
        className="absolute -right-24 -top-32 size-[420px] rounded-full bg-enamel-700/50 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-40 left-0 size-[360px] rounded-full bg-amber-700/25 blur-3xl"
      />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:gap-8 lg:pb-28 lg:pt-24">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border border-plaster/25 bg-plaster/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-200">
            <Icon name="spark" className="size-3.5" />
            {hero.eyebrow}
          </p>
          <h1 className="mt-5 max-w-[15ch] font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.04em] text-plaster sm:text-6xl lg:text-[68px]">
            {hero.headline}
          </h1>
          <p className="mt-5 max-w-xl text-base font-medium leading-relaxed text-plaster/85 sm:text-lg">
            {hero.subheadline}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href={hero.primaryAction.href}
              className={buttonClass(
                "primary",
                "lg",
                "bg-enamel-500 hover:bg-enamel-600",
              )}
            >
              {hero.primaryAction.label}
            </Link>
            <a
              href={hero.secondaryAction.href}
              className={buttonClass(
                "secondary",
                "lg",
                "overlay-glass border-plaster/30",
              )}
            >
              {hero.secondaryAction.label}
            </a>
          </div>
          <p className="mt-5 max-w-xl text-xs font-semibold leading-relaxed text-plaster/70 sm:text-sm">
            {hero.trustLine}
          </p>
        </div>
        <div className="flex justify-start lg:justify-end">
          <PreviewCard />
        </div>
      </div>
    </section>
  );
}
