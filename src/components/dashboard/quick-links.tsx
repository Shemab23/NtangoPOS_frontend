// "Your shortcuts": role-filtered link cards straight from src/data/navigation.ts
// so cashiers never see a door they cannot open.

import Link from "next/link";
import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { dashboardContent } from "@/data/dashboard";
import { navItemsForRole, type NavItem, type SessionRole } from "@/data/navigation";

const copy = dashboardContent;

function linksFor(role: SessionRole): NavItem[] {
  return navItemsForRole(role).filter((item) => item.id !== "dashboard");
}

export function QuickLinks({ role }: { role: SessionRole }) {
  const items = linksFor(role);
  return (
    <section aria-labelledby="quick-links-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="quick-links-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
          {copy.sections.quickLinks}
        </h2>
        <p className="text-xs font-semibold text-muted">
          {role === "owner" ? "Everything in the shop, one tap away." : "What a cashier can open on this till."}
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className={cx(
              "group flex h-full items-start gap-3.5 rounded-[18px] border border-line bg-fresh-coat p-4 transition-colors hover:border-enamel-500",
              item.id === "till" && "border-enamel-100 bg-enamel-50/60",
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "grid size-11 shrink-0 place-items-center rounded-[13px] border",
                item.id === "till"
                  ? "border-enamel-100 bg-enamel-100 text-enamel-800"
                  : "border-line bg-plaster text-enamel-700",
              )}
            >
              <Icon name={item.icon} className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-extrabold leading-tight text-ink">{item.label}</span>
                <Icon name="arrow-right" className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-1 block text-xs font-medium leading-relaxed text-muted">{item.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function QuickLinks_Loading() {
  return (
    <section aria-busy="true">
      <div className="skeleton h-6 w-40 rounded-full" />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="flex items-start gap-3.5 rounded-[18px] border border-line bg-fresh-coat p-4">
            <div className="skeleton size-11 shrink-0 rounded-[13px]" />
            <div className="flex-1">
              <div className="skeleton h-4 w-1/2 rounded-full" />
              <div className="mt-2 skeleton h-3 w-full rounded-full" />
              <div className="mt-1.5 skeleton h-3 w-3/4 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">{copy.sections.quickLinks}</span>
    </section>
  );
}

/** Offline variant: shortcuts are static links, so they keep working. */
export function QuickLinks_Offline({ role }: { role: SessionRole }) {
  return <QuickLinks role={role} />;
}
