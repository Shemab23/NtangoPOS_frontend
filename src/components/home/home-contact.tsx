import Image from "next/image";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/motion";
import { cx } from "@/lib/ui-classes";
import { homeContact } from "@/data/home";
import { ContactReportForm } from "./home-report";

const copy = homeContact;

function NoticeLine({ light = false }: { light?: boolean }) {
  return (
    <p
      className={cx(
        "inline-flex items-start gap-2.5 rounded-[14px] border px-3.5 py-2.5 text-left text-sm font-bold leading-snug backdrop-blur-sm",
        light
          ? "border-amber-300/30 bg-enamel-950/55 text-amber-200"
          : "border-amber-300/30 bg-ink/55 text-amber-200",
      )}
    >
      <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-amber-300" />
      <span>{copy.notice}</span>
    </p>
  );
}

function Actions({ tone }: { tone: "overlay" | "solid" }) {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3 sm:grid-cols-3">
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
              "flex min-h-[68px] items-center gap-3 rounded-[18px] px-4 py-3.5 text-left transition-colors",
              primary
                ? cx(
                    tone === "overlay"
                      ? "bg-enamel-500 text-plaster hover:bg-enamel-600"
                      : "bg-enamel-green text-plaster hover:bg-enamel-deep",
                    "shadow-[0_16px_36px_rgba(6,40,26,0.4)]",
                  )
                : tone === "overlay"
                  ? "border border-plaster/25 bg-ink/55 text-plaster backdrop-blur-md hover:border-plaster/45 hover:bg-ink/70"
                  : "border border-plaster/20 bg-enamel-800/75 text-plaster hover:border-plaster/40 hover:bg-enamel-800",
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "grid size-11 shrink-0 place-items-center rounded-[13px]",
                primary
                  ? "bg-plaster/15 text-plaster"
                  : tone === "overlay"
                    ? "bg-plaster/12 text-plaster"
                    : "bg-plaster/10 text-plaster",
              )}
            >
              <Icon name={action.icon} className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-extrabold leading-tight text-plaster">
                {action.label}
              </span>
              <span
                className={cx(
                  "mt-0.5 block truncate text-xs font-semibold",
                  primary ? "text-plaster/85" : "text-plaster/70",
                )}
              >
                {action.hint}
              </span>
            </span>
            <Icon
              name="arrow-right"
              className="size-5 shrink-0 text-plaster/70"
            />
          </a>
        );
      })}
    </div>
  );
}

function ContactBody({ tone }: { tone: "overlay" | "solid" }) {
  const light = tone === "solid";
  return (
    <div className="relative mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:py-28">
      <Reveal>
        <p
          className={cx(
            "text-xs font-extrabold uppercase tracking-[0.14em]",
            light ? "text-amber-300" : "text-amber-200",
          )}
        >
          {copy.eyebrow}
        </p>
        <h2 className="mx-auto mt-2 max-w-[18ch] font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] text-plaster drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] sm:text-5xl lg:text-[56px]">
          {copy.title}
        </h2>
        <div className="mt-5 flex justify-center">
          <NoticeLine light={light} />
        </div>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-plaster/85 drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]">
          {copy.body}
        </p>
      </Reveal>

      <Reveal delay={0.08} className="mt-8">
        <Actions tone={tone} />
      </Reveal>

      <Reveal delay={0.16}>
        <ContactReportForm />
      </Reveal>
    </div>
  );
}

/** Contact / Get Set Up: shopfront image behind everything, centred copy on a balanced scrim. */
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
        className="object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/55 to-ink/80 opacity-75"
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
      <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 py-16 sm:px-6 sm:py-20 lg:py-28">
        <div className="h-3 w-28 animate-pulse rounded-full bg-plaster/10" />
        <div className="h-12 w-4/5 animate-pulse rounded-[12px] bg-plaster/15" />
        <div className="h-12 w-3/5 animate-pulse rounded-[12px] bg-plaster/15" />
        <div className="mt-2 h-11 w-full max-w-md animate-pulse rounded-[14px] bg-plaster/10" />
        <div className="h-4 w-full max-w-lg animate-pulse rounded-full bg-plaster/10" />
        <div className="mt-2 grid w-full max-w-3xl gap-3 sm:grid-cols-3">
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
