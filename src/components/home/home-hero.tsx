import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/motion";
import { buttonClass } from "@/lib/ui-classes";
import { homeHero } from "@/data/home";

/** Home hero: the shop photo fills the band, copy sits centred on a light scrim so the picture still reads. */
export function HomeHero() {
  const hero = homeHero;
  return (
    <section className="relative isolate flex min-h-[78svh] items-center overflow-hidden bg-enamel-900 text-plaster">
      <Image
        src={hero.image.srcBetter ?? hero.image.src}
        alt={hero.image.alt}
        fill
        preload
        unoptimized
        sizes="100vw"
        className="object-cover object-center"
      />
      {/* Light, even scrim: enough contrast for the copy, never a blackout. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-ink/50 via-ink/20 to-ink/60"
      />

      <div className="relative mx-auto w-full max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <Reveal>
          <h1 className="mx-auto max-w-[18ch] font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.04em] text-plaster drop-shadow-[0_2px_18px_rgba(6,40,26,0.45)] sm:text-6xl lg:text-[74px]">
            {hero.headline}
          </h1>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mx-auto mt-6 max-w-2xl text-base font-medium leading-relaxed text-plaster/90 drop-shadow-[0_1px_10px_rgba(6,40,26,0.5)] sm:text-lg">
            {hero.subheadline}
          </p>
        </Reveal>
        <Reveal delay={0.16}>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href={hero.primaryAction.href}
              className={buttonClass("primary", "lg", "bg-enamel-500 hover:bg-enamel-600")}
            >
              {hero.primaryAction.label}
            </Link>
            <a
              href={hero.secondaryAction.href}
              className={buttonClass("secondary", "lg", "overlay-glass border-plaster/30")}
            >
              {hero.secondaryAction.label}
            </a>
          </div>
        </Reveal>
        <Reveal delay={0.24}>
          <p className="mx-auto mt-6 max-w-xl text-xs font-semibold leading-relaxed text-plaster/80 sm:text-sm">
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
        </Reveal>
      </div>
    </section>
  );
}

/** Loading variant: same footprint, skeleton bars on the deep enamel ground. */
export function HomeHero_Loading() {
  return (
    <section
      className="relative flex min-h-[78svh] items-center overflow-hidden bg-enamel-900 text-plaster"
      aria-busy="true"
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 px-4 py-20 sm:px-6 sm:py-28">
        <div className="h-14 w-[92%] animate-pulse rounded-[14px] bg-plaster/15 sm:h-16" />
        <div className="h-14 w-[70%] animate-pulse rounded-[14px] bg-plaster/15 sm:h-16" />
        <div className="mt-2 h-4 w-full max-w-lg animate-pulse rounded-full bg-plaster/10" />
        <div className="h-4 w-[85%] max-w-md animate-pulse rounded-full bg-plaster/10" />
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <div className="h-14 w-56 animate-pulse rounded-full bg-plaster/15" />
          <div className="h-14 w-56 animate-pulse rounded-full bg-plaster/10" />
        </div>
      </div>
      <span className="sr-only">Loading the hero</span>
    </section>
  );
}

/** Offline-safe hero: no background photo, same copy on a deep enamel ground. */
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
      <div className="relative mx-auto w-full max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <h1 className="mx-auto max-w-[18ch] font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.04em] text-plaster sm:text-6xl lg:text-[74px]">
          {hero.headline}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base font-medium leading-relaxed text-plaster/85 sm:text-lg">
          {hero.subheadline}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={hero.primaryAction.href}
            className={buttonClass("primary", "lg", "bg-enamel-500 hover:bg-enamel-600")}
          >
            {hero.primaryAction.label}
          </Link>
          <a
            href={hero.secondaryAction.href}
            className={buttonClass("secondary", "lg", "overlay-glass border-plaster/30")}
          >
            {hero.secondaryAction.label}
          </a>
        </div>
        <p className="mx-auto mt-6 max-w-xl text-xs font-semibold leading-relaxed text-plaster/70 sm:text-sm">
          {hero.trustLine}
        </p>
      </div>
    </section>
  );
}
