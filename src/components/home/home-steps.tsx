import { Icon } from "@/components/icons";
import { homeSteps, type HomeStep } from "@/data/home";

function StepCard({ step }: { step: HomeStep }) {
  return (
    <li className="relative flex h-full flex-col rounded-[20px] border border-plaster/10 bg-plaster/[0.06] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span
          aria-hidden="true"
          className="grid size-11 place-items-center rounded-full bg-amber font-display text-lg font-extrabold leading-none text-ink"
        >
          {step.number}
        </span>
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-[12px] border border-plaster/10 bg-plaster/[0.06] text-plaster/70">
          <Icon name={step.icon} className="size-5" />
        </span>
      </div>
      <h3 className="mt-5 text-lg font-extrabold leading-tight text-plaster">{step.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-plaster/70">{step.body}</p>
    </li>
  );
}

/** "How to get started": three numbered steps on a deep enamel band. */
export function HomeSteps() {
  return (
    <section id="how" className="bg-enamel-900 py-16 text-plaster sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">Guided setup</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
            {homeSteps.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-plaster/70">{homeSteps.subtitle}</p>
        </div>
        <ol className="mt-9 grid gap-4 md:grid-cols-3">
          {homeSteps.items.map((step) => (
            <StepCard key={step.number} step={step} />
          ))}
        </ol>
      </div>
    </section>
  );
}

export function HomeSteps_Loading() {
  return (
    <section className="bg-enamel-900 py-16 text-plaster sm:py-20" aria-busy="true">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <div className="h-3 w-32 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-9 w-64 animate-pulse rounded-[10px] bg-plaster/15" />
          <div className="h-4 w-3/4 animate-pulse rounded-full bg-plaster/10" />
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="rounded-[20px] border border-plaster/10 bg-plaster/[0.06] p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="size-11 animate-pulse rounded-full bg-plaster/15" />
                <div className="size-10 animate-pulse rounded-[12px] bg-plaster/10" />
              </div>
              <div className="mt-5 h-5 w-1/2 animate-pulse rounded-full bg-plaster/15" />
              <div className="mt-3 h-3.5 w-full animate-pulse rounded-full bg-plaster/10" />
              <div className="mt-2 h-3.5 w-5/6 animate-pulse rounded-full bg-plaster/10" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading how to get started</span>
    </section>
  );
}

/** Offline variant: static steps, same deep band. */
export function HomeSteps_Offline() {
  return <HomeSteps />;
}
