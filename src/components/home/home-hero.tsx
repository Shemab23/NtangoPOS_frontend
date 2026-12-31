import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/motion";
import { buttonClass } from "@/lib/ui-classes";
import { homeHero } from "@/data/home";

/** Home hero: the shop photo fills the band, copy sits centred on a balanced scrim so the picture still reads. */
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
      {/* Balanced semi-transparent grayish-charcoal scrim so plaster text reads cleanly */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/35 to-ink/80"
      />

      <div className="relative mx-auto w-full max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <Reveal>
          <h1 className="mx-auto max-w-[18ch] font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.04em] text-plaster drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)] sm:text-6xl lg:text-[74px]">
            {hero.headline}
          </h1>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mx-auto mt-6 max-w-2xl text-base font-medium leading-relaxed text-plaster/85 drop-shadow-[0_1px_10px_rgba(0,0,0,0.45)] sm:text-lg">
            {hero.subheadline}
          </p>
        </Reveal>
        <Reveal delay={0.16}>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href={hero.primaryAction.href}
              className={buttonClass(
                "primary",
                "lg",
                "bg-enamel-500 text-plaster shadow-[0_16px_36px_rgba(6,40,26,0.4)] hover:bg-enamel-500 hover:text-plaster",
              )}
            >
              {hero.primaryAction.label}
            </Link>
            <a
              href={hero.secondaryAction.href}
              className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-plaster/25 bg-ink/60 px-7 py-3.5 text-base font-extrabold text-plaster backdrop-blur-md"
            >
              {hero.secondaryAction.label}
            </a>
          </div>
        </Reveal>
        <Reveal delay={0.24}>
          <p className="mx-auto mt-6 max-w-xl text-xs font-semibold leading-relaxed text-plaster/80 drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)] sm:text-sm">
            {hero.trustLine}
          </p>
          <p className="mt-5 text-sm font-bold">
            <Link
              href="/partners"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/25 bg-ink/45 px-4 py-1.5 text-amber-200 backdrop-blur-sm"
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
            className={buttonClass(
              "primary",
              "lg",
              "bg-enamel-500 text-plaster hover:bg-enamel-500 hover:text-plaster",
            )}
          >
            {hero.primaryAction.label}
          </Link>
          <a
            href={hero.secondaryAction.href}
            className={buttonClass(
              "secondary",
              "lg",
              "border border-plaster/25 bg-enamel-800/80 text-plaster hover:border-plaster/25 hover:bg-enamel-800/80 hover:text-shadow-black",
            )}
          >
            {hero.secondaryAction.label}
          </a>
        </div>
        <p className="mx-auto mt-6 max-w-xl text-xs font-semibold leading-relaxed text-plaster/75 sm:text-sm">
          {hero.trustLine}
        </p>
      </div>
    </section>
  );
}
