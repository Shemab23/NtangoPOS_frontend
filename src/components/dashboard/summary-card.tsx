// "Today at a glance": totals from the daily summary endpoint, with loading
// and offline variants. Pure helpers are exported for unit tests.

import type { DailySummaryDto } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { cx } from "@/lib/ui-classes";
import { dashboardContent } from "@/data/dashboard";
import { formatRwf } from "@/lib/money";
import { formatTime } from "@/lib/time";

const copy = dashboardContent;

export interface PaymentMixRow {
  method: "cash" | "ussd";
  label: string;
  totalRwf: number;
  saleCount: number;
  share: number;
}

export interface CashierRow {
  id: string;
  name: string;
  totalRwf: number;
  saleCount: number;
}

export interface DayTotals {
  totalRwf: number;
  saleCount: number;
  averageRwf: number;
  ussdRwf: number;
  ussdShare: number;
  paymentMix: PaymentMixRow[];
  byCashier: CashierRow[];
}

/** Turn the daily summary DTO into the numbers the card shows. Never throws on empty data. */
export function summariseDay(summary: DailySummaryDto | null | undefined): DayTotals {
  const byPayment = summary?.byPaymentType ?? [];
  const totalRwf = byPayment.reduce((sum, row) => sum + row.totalRwf, 0);
  const saleCount = byPayment.reduce((sum, row) => sum + row.saleCount, 0);
  const ussdRwf = byPayment.filter((row) => row.paymentMethod === "ussd").reduce((sum, row) => sum + row.totalRwf, 0);

  const paymentMix: PaymentMixRow[] = (["cash", "ussd"] as const)
    .map((method) => {
      const row = byPayment.find((entry) => entry.paymentMethod === method);
      return {
        method,
        label: method === "cash" ? "Cash" : "USSD-QR",
        totalRwf: row?.totalRwf ?? 0,
        saleCount: row?.saleCount ?? 0,
        share: totalRwf > 0 ? Math.round(((row?.totalRwf ?? 0) / totalRwf) * 100) : 0,
      };
    })
    .filter((row) => row.saleCount > 0 || row.totalRwf > 0);

  const byCashier: CashierRow[] = (summary?.byCashier ?? [])
    .map((row) => ({
      id: row.cashierId,
      name: row.cashierName?.trim() || "Cashier",
      totalRwf: row.totalRwf,
      saleCount: row.saleCount,
    }))
    .sort((a, b) => b.totalRwf - a.totalRwf);

  return {
    totalRwf,
    saleCount,
    averageRwf: saleCount > 0 ? Math.round(totalRwf / saleCount) : 0,
    ussdRwf,
    ussdShare: totalRwf > 0 ? Math.round((ussdRwf / totalRwf) * 100) : 0,
    paymentMix,
    byCashier,
  };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[16px] border border-line bg-plaster/60 px-4 py-3.5">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className="tnum mt-1.5 font-display text-[26px] font-extrabold leading-none tracking-[-0.03em] text-ink">
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11px] font-semibold text-muted">{hint}</p> : null}
    </div>
  );
}

function SavedNote({ stale }: { stale?: boolean }) {
  return (
    <p
      className={cx(
        "mb-4 flex items-start gap-2 rounded-[12px] border px-3.5 py-2.5 text-xs font-semibold leading-snug",
        stale ? "border-amber-200 bg-amber-50 text-amber-800" : "border-line bg-plaster/70 text-muted",
      )}
    >
      <Icon name={stale ? "wifi-off" : "cloud"} className="mt-0.5 size-3.5 shrink-0" />
      <span>
        <span className="font-extrabold">{copy.sections.offline}</span>
      </span>
    </p>
  );
}

export interface SummaryCardProps {
  summary: DailySummaryDto | null;
  /** True when the figures come from the offline cache rather than a live answer. */
  stale?: boolean;
  updatedAt?: string | null;
}

/** Actual figures. Renders an honest empty state when nothing has been sold today. */
export function SummaryCard({ summary, stale = false, updatedAt }: SummaryCardProps) {
  const totals = summariseDay(summary);
  if (!summary || (totals.saleCount === 0 && totals.totalRwf === 0)) {
    return (
      <section aria-labelledby="summary-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="summary-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
            {copy.sections.snapshot}
          </h2>
          {summary?.date ? <span className="text-xs font-bold text-muted">{summary.date}</span> : null}
        </div>
        {stale ? <SavedNote stale /> : <div className="mt-4" />}
        <div className="rounded-[16px] border border-dashed border-line-strong bg-plaster/50 px-4 py-8 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-full bg-enamel-50 text-enamel-700">
            <Icon name="receipt" className="size-5" />
          </span>
          <p className="mt-3 text-sm font-bold text-ink">{copy.snapshot.empty}</p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="summary-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="summary-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
          {copy.sections.snapshot}
        </h2>
        <p className="text-xs font-bold text-muted">
          {summary.date}
          {updatedAt && !stale ? (
            <span>
              {" "}
              · {copy.snapshot.refreshed} {formatTime(updatedAt)}
            </span>
          ) : null}
        </p>
      </div>

      {stale ? <div className="mt-4" /> : null}
      {stale ? <SavedNote stale /> : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={copy.snapshot.sales} value={`${formatRwf(totals.totalRwf)} RWF`} hint={`${totals.saleCount} ${copy.snapshot.count.toLowerCase()}`} />
        <Stat label={copy.snapshot.count} value={String(totals.saleCount)} />
        <Stat label={copy.snapshot.average} value={`${formatRwf(totals.averageRwf)} RWF`} />
        <Stat
          label={copy.snapshot.ussd}
          value={`${totals.ussdShare}%`}
          hint={`${formatRwf(totals.ussdRwf)} RWF`}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{copy.snapshot.paymentMix}</p>
          <ul className="mt-3 space-y-3">
            {totals.paymentMix.map((row) => (
              <li key={row.method}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-bold text-ink">
                    {row.label}
                    <span className="ml-1.5 text-xs font-semibold text-muted">
                      {row.saleCount} {row.saleCount === 1 ? "sale" : "sales"}
                    </span>
                  </span>
                  <span className="tnum font-extrabold text-ink">{formatRwf(row.totalRwf)} RWF</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/5" aria-hidden="true">
                  <div
                    className={cx("h-full rounded-full", row.method === "cash" ? "bg-enamel-500" : "bg-amber")}
                    style={{ width: `${Math.max(row.share, row.totalRwf > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {totals.byCashier.length > 0 ? (
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{copy.snapshot.byCashier}</p>
            <ul className="mt-3 space-y-2">
              {totals.byCashier.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-plaster/50 px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-ink">{row.name}</span>
                    <span className="text-xs font-semibold text-muted">
                      {row.saleCount} {row.saleCount === 1 ? "receipt" : "receipts"}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(row.totalRwf)} RWF</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Skeleton variant. */
export function SummaryCard_Loading() {
  return (
    <section aria-busy="true" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="skeleton h-6 w-48 rounded-full" />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="rounded-[16px] border border-line bg-plaster/60 px-4 py-3.5">
            <div className="skeleton h-3 w-20 rounded-full" />
            <div className="mt-2.5 skeleton h-7 w-28 rounded-[8px]" />
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="skeleton h-3 w-24 rounded-full" />
          <div className="skeleton h-4 w-full rounded-full" />
          <div className="skeleton h-4 w-3/4 rounded-full" />
        </div>
        <div className="space-y-3">
          <div className="skeleton h-3 w-20 rounded-full" />
          <div className="skeleton h-10 w-full rounded-[12px]" />
          <div className="skeleton h-10 w-full rounded-[12px]" />
        </div>
      </div>
      <span className="sr-only">{copy.sections.snapshot}</span>
    </section>
  );
}

/** Offline variant: cached figures when present, otherwise an honest empty panel. */
export function SummaryCard_Offline({ summary }: { summary?: DailySummaryDto | null }) {
  if (summary) return <SummaryCard summary={summary} stale />;
  return (
    <section aria-labelledby="summary-offline-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <h2 id="summary-offline-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
        {copy.sections.snapshot}
      </h2>
      <div className="mt-4 flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-4">
        <Icon name="wifi-off" className="mt-0.5 size-5 shrink-0 text-amber-800" />
        <div>
          <p className="text-sm font-extrabold text-ink">{copy.sections.offline}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink/70">{copy.sections.noCache}</p>
        </div>
      </div>
    </section>
  );
}
