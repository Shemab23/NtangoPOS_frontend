// "Low stock" card on the dashboard: what is at or below its threshold at the
// chosen branch. Owner sees a link to the stock desk; cashiers see a note.

import Link from "next/link";
import type { StockLevelDto } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { dashboardContent } from "@/data/dashboard";
import { formatRwf } from "@/lib/money";

const copy = dashboardContent;

function quantity(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function ItemRow({ level }: { level: StockLevelDto }) {
  const out = level.currentStock <= 0;
  return (
    <li className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/50 px-3.5 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-extrabold text-ink">{level.name}</p>
        <p className="mt-0.5 text-xs font-semibold text-muted">
          Low level {quantity(level.lowStockThreshold)} {level.unitLabel} · {formatRwf(level.priceRwf)} RWF
        </p>
      </div>
      <span
        className={cx(
          "tnum shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold",
          out ? "bg-brick-wash text-brick" : "bg-amber-wash text-amber-ink",
        )}
      >
        {quantity(level.currentStock)} {level.unitLabel}
      </span>
    </li>
  );
}

export interface LowStockCardProps {
  levels: StockLevelDto[] | null;
  branchName?: string | null;
  canManage: boolean;
  stale?: boolean;
}

/** Actual list (also used with cached data when offline). */
export function LowStockCard({ levels, branchName, canManage, stale = false }: LowStockCardProps) {
  const items = levels ?? [];
  return (
    <section aria-labelledby="low-stock-title" className="flex h-full flex-col rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="low-stock-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
            {copy.lowStock.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{copy.lowStock.body}</p>
        </div>
        <span
          className={cx(
            "tnum inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-2.5 text-sm font-extrabold",
            items.length > 0 ? "bg-amber text-ink" : "bg-enamel-50 text-enamel-700",
          )}
        >
          {items.length}
        </span>
      </div>

      {branchName ? (
        <p className="mt-2 text-xs font-bold text-muted">
          {branchName}
          {items.length > 0 ? ` · ${items.length} ${copy.lowStock.items}` : ""}
          {stale ? " · saved on this device" : ""}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-[16px] border border-enamel-100 bg-enamel-50 px-4 py-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-enamel-100 text-enamel-700">
            <Icon name="check" className="size-4" />
          </span>
          <p className="text-sm font-bold text-enamel-800">{copy.lowStock.empty}</p>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {items.slice(0, 6).map((level) => (
            <ItemRow key={level.productId} level={level} />
          ))}
          {items.length > 6 ? (
            <li className="px-1 pt-1 text-xs font-semibold text-muted">+{items.length - 6} more</li>
          ) : null}
        </ul>
      )}

      <div className="mt-auto pt-4">
        {canManage ? (
          <Link
            href="/owner?tab=stock"
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-enamel-700 transition-colors hover:text-enamel-900"
          >
            {copy.lowStock.cta}
            <Icon name="arrow-right" className="size-4" />
          </Link>
        ) : (
          <p className="text-xs font-semibold text-muted">{copy.lowStock.viewOnly}</p>
        )}
      </div>
    </section>
  );
}

export function LowStockCard_Loading() {
  return (
    <section aria-busy="true" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start justify-between">
        <div>
          <div className="skeleton h-6 w-32 rounded-full" />
          <div className="mt-2.5 skeleton h-3.5 w-56 rounded-full" />
        </div>
        <div className="skeleton size-8 rounded-full" />
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center justify-between rounded-[14px] border border-line bg-plaster/50 px-3.5 py-3">
            <div className="flex-1">
              <div className="skeleton h-4 w-2/3 rounded-full" />
              <div className="mt-2 skeleton h-3 w-1/2 rounded-full" />
            </div>
            <div className="skeleton h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
      <span className="sr-only">{copy.lowStock.title}</span>
    </section>
  );
}

/** Offline with nothing cached for this branch. */
export function LowStockCard_Offline({ levels, branchName, canManage }: LowStockCardProps) {
  if (levels) return <LowStockCard levels={levels} branchName={branchName} canManage={canManage} stale />;
  return (
    <section aria-labelledby="low-stock-offline-title" className="flex h-full flex-col rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <h2 id="low-stock-offline-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
        {copy.lowStock.title}
      </h2>
      <div className="mt-4 flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-4">
        <Icon name="wifi-off" className="mt-0.5 size-5 shrink-0 text-amber-800" />
        <div>
          <p className="text-sm font-extrabold text-ink">{copy.sections.offline}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink/70">{copy.sections.noCache}</p>
        </div>
      </div>
      <p className="mt-auto pt-4 text-xs font-semibold text-muted">{copy.lowStock.body}</p>
    </section>
  );
}
