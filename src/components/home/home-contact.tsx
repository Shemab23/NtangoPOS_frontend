import Image from "next/image";
import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { homeContact } from "@/data/home";

const copy = homeContact;

function NoticeLine({ light = false }: { light?: boolean }) {
  return (
    <p
      className={cx(
        "inline-flex items-start gap-2.5 rounded-[14px] border px-3.5 py-2.5 text-sm font-bold leading-snug",
        light
          ? "border-amber-200/40 bg-amber-100/15 text-amber-100"
          : "border-amber-200 bg-amber-50 text-amber-800",
      )}
    >
      <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
      <span>{copy.notice}</span>
    </p>
  );
}

function Actions({ tone }: { tone: "overlay" | "solid" }) {
  return (
    <div className="flex flex-col gap-3">
      {copy.actions.map((action) => {
        const primary = action.variant === "primary";
        return (
          <a
            key={action.id}
            href={action.href}
            {...(action.external
              ? { target: "_blank", rel: "noreferrer" }
              : {})}
            className={cx(
              "flex min-h-[68px] items-center gap-3.5 rounded-[18px] px-4 py-3.5 transition-colors",
              primary
                ? cx(
                    tone === "overlay"
                      ? "bg-enamel-500 text-plaster hover:bg-enamel-600"
                      : "bg-enamel-green text-plaster hover:bg-enamel-deep",
                    "shadow-[0_16px_36px_rgba(6,40,26,0.35)]",
                  )
                : tone === "overlay"
                  ? "overlay-glass border border-plaster/40"
                  : "border border-line-strong bg-fresh-coat text-ink hover:border-ink",
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "grid size-11 shrink-0 place-items-center rounded-[13px]",
                primary
                  ? "bg-plaster/15 text-plaster"
                  : tone === "overlay"
                    ? "bg-ink/10 text-ink"
                    : "bg-enamel-50 text-enamel-700",
              )}
            >
              <Icon name={action.icon} className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-extrabold leading-tight">
                {action.label}
              </span>
              <span
                className={cx(
                  "mt-0.5 block truncate text-xs font-semibold",
                  primary
                    ? "text-plaster/80"
                    : tone === "overlay"
                      ? "text-ink/70"
                      : "text-muted",
                )}
              >
                {action.hint}
              </span>
            </span>
            <Icon name="arrow-right" className="size-5 shrink-0 opacity-70" />
          </a>
        );
      })}
    </div>
  );
}

function ContactBody({ tone }: { tone: "overlay" | "solid" }) {
  const light = tone === "solid";
  return (
    <div className="relative mx-auto grid max-w-6xl gap-9 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:items-center lg:gap-12 lg:py-28">
      <div className="min-w-0">
        <p
          className={cx(
            "text-xs font-extrabold uppercase tracking-[0.14em]",
            light ? "text-amber-300" : "text-amber-200",
          )}
        >
          {copy.eyebrow}
        </p>
        <h2 className="mt-2 max-w-[14ch] font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] text-plaster sm:text-5xl">
          {copy.title}
        </h2>
        <div className="mt-5">
          <NoticeLine light={light} />
        </div>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-plaster/80">
          {copy.body}
        </p>
        <ul className="mt-5 space-y-2.5">
          {copy.bullets.map((bullet) => (
            <li
              key={bullet}
              className="flex items-start gap-2.5 text-sm font-semibold leading-snug text-plaster/85"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-amber-200/20 text-amber-200"
              >
                <Icon name="check" className="size-3.5" />
              </span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0">
        <Actions tone={tone} />
      </div>
    </div>
  );
}

/** Contact / Get Set Up: shopfront image behind everything, buttons overlaid on glass. */
export function HomeContact() {
  return (
    <section
      id="contact"
      className="relative isolate overflow-hidden bg-enamel-900 text-plaster"
    >
      <Image
        src={copy.image.srcBetter ?? copy.image.src}
        alt={copy.image.alt}
        fill
        unoptimized
        sizes="100vw"
        className="object-cover object-[76%_center]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-ink/15 opacity-70"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-ink/25"
      />
      <ContactBody tone="overlay" />
    </section>
  );
}

export function HomeContact_Loading() {
  return (
    <section
      id="contact"
      className="relative overflow-hidden bg-enamel-900 text-plaster"
      aria-busy="true"
    >
      <div className="relative mx-auto grid max-w-6xl gap-9 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:items-center lg:gap-12 lg:py-28">
        <div className="flex flex-col gap-4">
          <div className="h-3 w-28 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-12 w-4/5 animate-pulse rounded-[12px] bg-plaster/15" />
          <div className="h-12 w-3/5 animate-pulse rounded-[12px] bg-plaster/15" />
          <div className="mt-2 h-11 w-full max-w-md animate-pulse rounded-[14px] bg-plaster/10" />
          <div className="h-4 w-full max-w-lg animate-pulse rounded-full bg-plaster/10" />
          <div className="h-4 w-5/6 max-w-md animate-pulse rounded-full bg-plaster/10" />
          <div className="mt-2 flex flex-col gap-2">
            <div className="h-4 w-72 animate-pulse rounded-full bg-plaster/10" />
            <div className="h-4 w-64 animate-pulse rounded-full bg-plaster/10" />
            <div className="h-4 w-56 animate-pulse rounded-full bg-plaster/10" />
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-[68px] animate-pulse rounded-[18px] bg-plaster/10"
            />
          ))}
        </div>
      </div>
      <span className="sr-only">Loading contact options</span>
    </section>
  );
}

/** Offline-safe contact: no photo needed, the buttons are plain links. */
export function HomeContact_Offline() {
  return (
    <section
      id="contact"
      className="relative overflow-hidden bg-enamel-900 text-plaster"
    >
      <div
        aria-hidden="true"
        className="absolute -right-24 top-0 size-[420px] rounded-full bg-enamel-700/45 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-32 left-10 size-[320px] rounded-full bg-amber-700/25 blur-3xl"
      />
      <ContactBody tone="solid" />
    </section>
  );
}
