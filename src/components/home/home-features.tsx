import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { homeFeatures, type HomeFeature } from "@/data/home";

const TONE: Record<HomeFeature["tone"], string> = {
  enamel: "border-enamel-100 bg-enamel-50 text-enamel-700",
  amber: "border-amber-100 bg-amber-50 text-amber-800",
  ink: "border-ink/10 bg-ink/5 text-ink",
  brick: "border-brick-100 bg-brick-50 text-brick-700",
};

function FeatureCard({ item }: { item: HomeFeature }) {
  return (
    <article className="flex h-full flex-col rounded-[20px] border border-line bg-fresh-coat p-5 sm:p-6">
      <span
        aria-hidden="true"
        className={cx("grid size-11 shrink-0 place-items-center rounded-[13px] border", TONE[item.tone])}
      >
        <Icon name={item.icon} className="size-5" />
      </span>
      <h3 className="mt-5 text-lg font-extrabold leading-tight tracking-[-0.015em] text-ink">{item.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
    </article>
  );
}

/** "What you get": four calm cards, tinted icon seals, no saturated blocks. */
export function HomeFeatures() {
  return (
    <section id="features" className="bg-plaster py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-enamel-700">Built for the counter</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            {homeFeatures.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted">{homeFeatures.subtitle}</p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {homeFeatures.items.map((item) => (
            <FeatureCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeFeatures_Loading() {
  return (
    <section className="bg-plaster py-16 sm:py-20" aria-busy="true">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <div className="skeleton h-3 w-32 rounded-full" />
          <div className="skeleton h-9 w-64 rounded-[10px]" />
          <div className="skeleton h-4 w-full rounded-full" />
          <div className="skeleton h-4 w-3/4 rounded-full" />
        </div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="rounded-[20px] border border-line bg-fresh-coat p-5 sm:p-6">
              <div className="skeleton size-11 rounded-[13px]" />
              <div className="skeleton mt-5 h-5 w-4/5 rounded-full" />
              <div className="mt-3 skeleton h-3.5 w-full rounded-full" />
              <div className="mt-2 skeleton h-3.5 w-11/12 rounded-full" />
              <div className="mt-2 skeleton h-3.5 w-2/3 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading what you get</span>
    </section>
  );
}

/** Offline variant: this section is static copy, so it renders the same cards with a note. */
export function HomeFeatures_Offline() {
  return (
    <section id="features" className="bg-plaster py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-enamel-700">Built for the counter</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            {homeFeatures.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted">{homeFeatures.subtitle}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-enamel-700">
            <Icon name="wifi-off" className="size-3.5" />
            Saved on this device — works offline too.
          </p>
        </div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {homeFeatures.items.map((item) => (
            <FeatureCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
