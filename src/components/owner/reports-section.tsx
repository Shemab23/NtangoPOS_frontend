"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Field, Notice, buttonClass, cx, inputClass } from "@/components/ui";
import { buildSalesCsv, filterSales, type SalesExportFilters } from "@/lib/csv";
import { downloadTextFile } from "@/lib/download";
import { formatQty, formatRwf } from "@/lib/money";
import { formatDate, formatTime, kigaliToday, lastDays, shiftDay } from "@/lib/time";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";

type MethodFilter = "all" | "cash" | "ussd";

function presetRange(preset: "today" | "yesterday" | "week"): { from: string; to: string } {
  const today = kigaliToday();
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const yesterday = shiftDay(today, -1);
    return { from: yesterday, to: yesterday };
  }
  return { from: lastDays(today, 7)[0], to: today };
}

/** Reports & CSV: a quiet daily summary, breakdowns, and filtered line-level exports. */
export function ReportsSection() {
  const { state } = usePos();
  const today = kigaliToday();

  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState("all");
  const [method, setMethod] = useState<MethodFilter>("all");

  const [exportFilters, setExportFilters] = useState<SalesExportFilters>({
    from: today,
    to: today,
    branchId: "",
    cashierId: "",
    method: "all",
    categoryId: "",
    customer: "",
    receiptNo: "",
  });
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const advanced = state.tenant.flags.advancedExports;

  const reportFilters: SalesExportFilters = {
    from,
    to,
    branchId: branchId === "all" ? "" : branchId,
    cashierId: "",
    method,
    categoryId: "",
    customer: "",
    receiptNo: "",
  };
  const filtered = filterSales(state.sales, reportFilters);
  const newestFirst = [...filtered].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const total = filtered.reduce((sum, sale) => sum + sale.total, 0);
  const cashSales = filtered.filter((sale) => sale.payment.method === "cash");
  const ussdSales = filtered.filter((sale) => sale.payment.method === "ussd");
  const cashTotal = cashSales.reduce((sum, sale) => sum + sale.total, 0);
  const ussdTotal = ussdSales.reduce((sum, sale) => sum + sale.total, 0);
  const average = filtered.length > 0 ? Math.round(total / filtered.length) : 0;

  // By item
  const itemMap = new Map<string, { name: string; unit: string; qtyMilli: number; revenue: number }>();
  for (const sale of filtered) {
    for (const line of sale.lines) {
      const entry = itemMap.get(line.productId) ?? { name: line.name, unit: line.unit, qtyMilli: 0, revenue: 0 };
      entry.qtyMilli += line.qtyMilli;
      entry.revenue += line.lineTotal;
      itemMap.set(line.productId, entry);
    }
  }
  const topItems = [...itemMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);

  // By cashier
  const cashierMap = new Map<string, { name: string; count: number; total: number }>();
  for (const sale of filtered) {
    const entry = cashierMap.get(sale.cashierId) ?? { name: sale.cashierName, count: 0, total: 0 };
    entry.count += 1;
    entry.total += sale.total;
    cashierMap.set(sale.cashierId, entry);
  }
  const byCashier = [...cashierMap.values()].sort((a, b) => b.total - a.total);

  // Tax
  const taxMap = new Map<string, { name: string; rate: number; mode: string; base: number; tax: number }>();
  for (const sale of filtered) {
    for (const row of sale.taxBreakdown) {
      const key = `${row.name}|${row.rate}|${row.mode}`;
      const entry = taxMap.get(key) ?? { name: row.name, rate: row.rate, mode: row.mode, base: 0, tax: 0 };
      entry.base += row.base;
      entry.tax += row.tax;
      taxMap.set(key, entry);
    }
  }
  const taxRows = [...taxMap.values()].sort((a, b) => b.tax - a.tax || a.name.localeCompare(b.name));
  const taxTotal = taxRows.reduce((sum, row) => sum + row.tax, 0);

  const exportSales = filterSales(state.sales, exportFilters);
  const exportLineCount = exportSales.reduce(
    (count, sale) =>
      count +
      (exportFilters.categoryId
        ? sale.lines.filter((line) => line.categoryId === exportFilters.categoryId).length
        : sale.lines.length),
    0,
  );

  function applyReportPreset(preset: "today" | "yesterday" | "week") {
    const range = presetRange(preset);
    setFrom(range.from);
    setTo(range.to);
  }

  function applyExportPreset(preset: "today" | "yesterday" | "week") {
    const range = presetRange(preset);
    setExportFilters((current) => ({ ...current, ...range }));
    setExportNote(null);
    setExportError(null);
  }

  function patchExport(partial: Partial<SalesExportFilters>) {
    setExportFilters((current) => ({ ...current, ...partial }));
    setExportNote(null);
    setExportError(null);
  }

  function downloadCsv() {
    if (exportFilters.from && exportFilters.to && exportFilters.from > exportFilters.to) {
      setExportError("The “from” date is after the “to” date. Swap them and try again.");
      setExportNote(null);
      return;
    }
    if (exportLineCount === 0) {
      setExportError("No sale lines match these filters. Widen the dates or clear a field.");
      setExportNote(null);
      return;
    }
    const csv = buildSalesCsv(state.sales, state.categories, exportFilters);
    const name = `ntango-sales-${exportFilters.from || "start"}-to-${exportFilters.to || "end"}.csv`;
    downloadTextFile(name, `\uFEFF${csv}`, "text/csv;charset=utf-8");
    setExportError(null);
    setExportNote(`${name} downloaded · ${exportLineCount} ${exportLineCount === 1 ? "line" : "lines"}.`);
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Sales report"
        description="Totals, item movement, cashier share and tax for the chosen days. Dates and times are Kigali time."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[0.75fr_0.75fr_1fr_0.8fr_auto] lg:items-end">
          <Field label="From" htmlFor="rep-from">
            <input
              id="rep-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="To" htmlFor="rep-to">
            <input
              id="rep-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Branch" htmlFor="rep-branch">
            <select
              id="rep-branch"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className={inputClass}
            >
              <option value="all">All branches</option>
              {state.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.open ? "" : " (closed)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment" htmlFor="rep-method">
            <select
              id="rep-method"
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodFilter)}
              className={inputClass}
            >
              <option value="all">Cash + USSD-QR</option>
              <option value="cash">Cash only</option>
              <option value="ussd">USSD-QR only</option>
            </select>
          </Field>
          <div className="flex flex-wrap gap-1.5 lg:justify-end lg:pb-0.5">
            {(
              [
                ["today", "Today"],
                ["yesterday", "Yesterday"],
                ["week", "7 days"],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => applyReportPreset(preset)}
                className="h-9 rounded-full border border-line-strong bg-fresh-coat px-3 text-xs font-bold text-ink transition-colors hover:border-ink"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {from && to && from > to ? (
          <div className="mt-3">
            <Notice tone="amber">The “from” date is after the “to” date, so nothing can match. Swap them to see sales.</Notice>
          </div>
        ) : null}

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[18px] bg-enamel-green px-4 py-3.5 text-plaster">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/70">Collected</p>
            <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em]">
              {formatRwf(total)} <span className="text-sm font-bold text-plaster/70">RWF</span>
            </p>
            <p className="mt-2 text-[11px] font-semibold text-plaster/75">
              {formatDate(to || today)} · average basket {formatRwf(average)} RWF
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Sales</p>
            <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
              {filtered.length}
            </p>
            <p className="mt-2 text-[11px] font-semibold text-muted">
              {formatDate(from || today)} → {formatDate(to || today)}
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Cash</p>
            <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
              {formatRwf(cashTotal)}{" "}
              <span className="text-sm font-bold text-muted">RWF</span>
            </p>
            <p className="mt-2 text-[11px] font-semibold text-muted">
              {cashSales.length} {cashSales.length === 1 ? "sale" : "sales"}
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">USSD-QR</p>
            <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
              {formatRwf(ussdTotal)}{" "}
              <span className="text-sm font-bold text-muted">RWF</span>
            </p>
            <p className="mt-2 text-[11px] font-semibold text-muted">
              {ussdSales.length} {ussdSales.length === 1 ? "sale" : "sales"} confirmed by staff
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section aria-label="Top items" className="rounded-[18px] border border-line bg-plaster/35 p-4">
            <h3 className="font-display text-lg font-extrabold text-ink">Top items by value</h3>
            {topItems.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No items sold in this range.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {topItems.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{item.name}</p>
                      <p className="tnum text-xs text-muted">
                        {formatQty(item.qtyMilli)} {item.unit} sold
                      </p>
                    </div>
                    <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(item.revenue)} RWF</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="By cashier" className="rounded-[18px] border border-line bg-plaster/35 p-4">
            <h3 className="font-display text-lg font-extrabold text-ink">By cashier</h3>
            {byCashier.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nobody has sales in this range.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {byCashier.map((row) => (
                  <li key={row.name} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{row.name}</p>
                      <p className="tnum text-xs text-muted">
                        {row.count} {row.count === 1 ? "sale" : "sales"}
                      </p>
                    </div>
                    <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(row.total)} RWF</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Payment mix" className="rounded-[18px] border border-line bg-plaster/35 p-4">
            <h3 className="font-display text-lg font-extrabold text-ink">Payment mix</h3>
            {filtered.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No payments to split yet.</p>
            ) : (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                  <span className="bg-enamel-green" style={{ width: `${(cashTotal / (total || 1)) * 100}%` }} />
                  <span className="bg-amber" style={{ width: `${(ussdTotal / (total || 1)) * 100}%` }} />
                </div>
                <ul className="mt-3 space-y-2 text-sm">
                  <li className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 font-bold text-ink">
                      <span aria-hidden="true" className="size-2.5 rounded-full bg-enamel-green" />
                      Cash · {cashSales.length}
                    </span>
                    <span className="tnum font-bold">{formatRwf(cashTotal)} RWF</span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 font-bold text-ink">
                      <span aria-hidden="true" className="size-2.5 rounded-full bg-amber" />
                      USSD-QR · {ussdSales.length}
                    </span>
                    <span className="tnum font-bold">{formatRwf(ussdTotal)} RWF</span>
                  </li>
                </ul>
                <p className="mt-3 text-xs leading-snug text-muted">
                  USSD-QR totals only include payments a cashier confirmed after the payer&apos;s name was entered.
                </p>
              </>
            )}
          </section>

          <section aria-label="Tax breakdown" className="rounded-[18px] border border-line bg-plaster/35 p-4">
            <h3 className="font-display text-lg font-extrabold text-ink">Tax breakdown</h3>
            {taxRows.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No tax lines in this range.</p>
            ) : (
              <>
                <ul className="mt-2 divide-y divide-line">
                  {taxRows.map((row) => (
                    <li key={`${row.name}-${row.rate}-${row.mode}`} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {row.name} <span className="font-semibold text-muted">· {row.mode}</span>
                        </p>
                        <p className="tnum text-xs text-muted">on {formatRwf(row.base)} RWF</p>
                      </div>
                      <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(row.tax)} RWF</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs font-bold text-ink">
                  Tax in this range: <span className="tnum">{formatRwf(taxTotal)} RWF</span>
                </p>
              </>
            )}
          </section>
        </div>
      </OwnerCard>

      <OwnerCard
        title="Recent sales"
        description={`Newest first · ${newestFirst.length} ${newestFirst.length === 1 ? "sale" : "sales"} in the report range. Open any receipt to reprint it.`}
      >
        {newestFirst.length === 0 ? (
          <p className="rounded-[16px] border border-dashed border-line-strong bg-plaster/60 px-4 py-6 text-center text-sm text-muted">
            No sales match this range. Try “Yesterday” or “7 days”.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {newestFirst.slice(0, 8).map((sale) => (
              <li key={sale.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                <span className="rounded-[8px] bg-ink px-2 py-1 font-mono text-xs font-bold text-plaster">
                  {sale.receiptNo}
                </span>
                <div className="min-w-0 flex-1 basis-44">
                  <p className="truncate text-sm font-bold text-ink">
                    {sale.customerName ?? "Walk-in customer"}
                    <span className="font-semibold text-muted"> · {sale.branchName} · {sale.cashierName}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    {formatDate(sale.createdAt)} {formatTime(sale.createdAt)}
                    <Badge tone={sale.payment.method === "ussd" ? "amber" : "neutral"}>
                      {sale.payment.method === "ussd" ? sale.payment.channelLabel : "Cash"}
                    </Badge>
                    {!sale.synced ? <Badge tone="amber">Waiting to sync</Badge> : null}
                  </p>
                </div>
                <span className="tnum text-sm font-extrabold text-ink">{formatRwf(sale.total)} RWF</span>
                <Link href={`/receipt/${sale.id}`} className={buttonClass("secondary", "sm")}>
                  <Icon name="receipt" className="size-3.5" />
                  Receipt
                </Link>
              </li>
            ))}
          </ul>
        )}
      </OwnerCard>

      <OwnerCard
        title="Export CSV"
        description="Pick exactly what leaves the shop. One row per sale line, with receipt, branch, cashier, customer, payment, item, tax and sync flag. Opens in Excel or Google Sheets."
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold uppercase tracking-[0.08em] text-muted">Quick dates</span>
          {(
            [
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["week", "Last 7 days"],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyExportPreset(preset)}
              className="h-9 rounded-full border border-line-strong bg-fresh-coat px-3 text-xs font-bold text-ink transition-colors hover:border-ink"
            >
              {label}
            </button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => {
              setExportFilters({
                from: today,
                to: today,
                branchId: "",
                cashierId: "",
                method: "all",
                categoryId: "",
                customer: "",
                receiptNo: "",
              });
              setExportNote(null);
              setExportError(null);
            }}
          >
            Reset filters
          </Button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="From" htmlFor="exp-from">
            <input
              id="exp-from"
              type="date"
              value={exportFilters.from}
              onChange={(event) => patchExport({ from: event.target.value })}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="To" htmlFor="exp-to">
            <input
              id="exp-to"
              type="date"
              value={exportFilters.to}
              onChange={(event) => patchExport({ to: event.target.value })}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Branch" htmlFor="exp-branch">
            <select
              id="exp-branch"
              value={exportFilters.branchId}
              onChange={(event) => patchExport({ branchId: event.target.value })}
              className={inputClass}
            >
              <option value="">All branches</option>
              {state.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.open ? "" : " (closed)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cashier" htmlFor="exp-cashier">
            <select
              id="exp-cashier"
              value={exportFilters.cashierId}
              onChange={(event) => patchExport({ cashierId: event.target.value })}
              className={inputClass}
            >
              <option value="">All staff</option>
              {state.staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.role === "owner" ? " (owner)" : ""}
                  {member.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment method" htmlFor="exp-method">
            <select
              id="exp-method"
              value={exportFilters.method}
              onChange={(event) => patchExport({ method: event.target.value as MethodFilter })}
              className={inputClass}
            >
              <option value="all">All payments</option>
              <option value="cash">Cash only</option>
              <option value="ussd">USSD-QR only</option>
            </select>
          </Field>
          <Field
            label="Category"
            htmlFor="exp-category"
            hint={advanced ? "Keeps only matching item lines." : "Not included on this plan."}
          >
            <select
              id="exp-category"
              value={exportFilters.categoryId}
              disabled={!advanced}
              onChange={(event) => patchExport({ categoryId: event.target.value })}
              className={cx(inputClass, "disabled:opacity-50")}
            >
              <option value="">All categories</option>
              {state.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Customer name"
            htmlFor="exp-customer"
            hint={advanced ? "Partial name is enough." : "Not included on this plan."}
          >
            <input
              id="exp-customer"
              value={exportFilters.customer}
              disabled={!advanced}
              onChange={(event) => patchExport({ customer: event.target.value })}
              placeholder="e.g. Claudine"
              autoComplete="off"
              className={cx(inputClass, "disabled:opacity-50")}
            />
          </Field>
          <Field
            label="Receipt number"
            htmlFor="exp-receipt"
            hint={advanced ? "e.g. KIM-0004" : "Not included on this plan."}
          >
            <input
              id="exp-receipt"
              value={exportFilters.receiptNo}
              disabled={!advanced}
              onChange={(event) => patchExport({ receiptNo: event.target.value })}
              placeholder="e.g. KIM"
              autoComplete="off"
              className={cx(inputClass, "font-mono disabled:opacity-50")}
            />
          </Field>
        </div>

        {!advanced ? (
          <div className="mt-3">
            <Notice tone="amber">
              Category, customer and receipt-number filters are part of the advanced exports add-on. Date, branch,
              cashier and payment filters still work, and nothing stops you selling.
            </Notice>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-plaster px-4 py-3.5">
          <div>
            <p className="text-sm font-extrabold text-ink">
              {exportLineCount} {exportLineCount === 1 ? "sale line" : "sale lines"} from {exportSales.length}{" "}
              {exportSales.length === 1 ? "sale" : "sales"} ready
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted">
              Saved as a UTF-8 CSV with a BOM so accents and “RWF” open cleanly. Downloaded to this device only.
            </p>
          </div>
          <Button size="lg" onClick={downloadCsv} icon={<Icon name="download" className="size-5" />}>
            Download CSV
          </Button>
        </div>
        {exportError ? (
          <div className="mt-3">
            <Notice tone="brick">{exportError}</Notice>
          </div>
        ) : null}
        <SavedNote message={exportNote} />
      </OwnerCard>
    </div>
  );
}
