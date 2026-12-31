"use client";

import { useState } from "react";
import { useBranches } from "@/api/branches";
import { useCategories, useProducts } from "@/api/catalogue";
import { apiErrorMessage, isOfflineError } from "@/api/errors";
import { useDailySummary, useExportSalesCsv, type SalesCsvFilters } from "@/api/reports";
import { useUsers } from "@/api/staff";
import { useTenant } from "@/api/tenant";
import { Icon } from "@/components/icons";
import { Button, Field, Notice, cx, inputClass } from "@/components/ui";
import { downloadTextFile } from "@/lib/download";
import { formatRwf } from "@/lib/money";
import { formatDate, kigaliToday, lastDays, shiftDay } from "@/lib/time";
import { EmptyPanel, OwnerCard, SavedNote } from "./owner-ui";

type MethodFilter = "all" | "cash" | "ussd";

const PAYMENT_LABEL: Record<string, string> = {
  cash: "Cash",
  ussd: "USSD-QR",
};

function presetRange(preset: "today" | "yesterday" | "week"): { from: string; to: string } {
  const today = kigaliToday();
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const yesterday = shiftDay(today, -1);
    return { from: yesterday, to: yesterday };
  }
  return { from: lastDays(today, 7)[0], to: today };
}

/** Kigali is UTC+2 all year; convert a YYYY-MM-DD day into an offset-aware ISO instant. */
function kigaliStartIso(day: string): string | undefined {
  return day ? new Date(`${day}T00:00:00+02:00`).toISOString() : undefined;
}

function kigaliEndIso(day: string): string | undefined {
  return day ? new Date(`${day}T23:59:59.999+02:00`).toISOString() : undefined;
}

/** Reports & CSV: live daily summary from the API plus server-built CSV exports. */
export function ReportsSection() {
  const today = kigaliToday();
  const branchesQuery = useBranches();
  const usersQuery = useUsers();
  const categoriesQuery = useCategories();
  const productsQuery = useProducts();
  const tenantQuery = useTenant();

  const branches = branchesQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const advanced = tenantQuery.data?.advancedExports ?? false;

  // ---------------------------------------------------------------- daily summary
  const [date, setDate] = useState(today);
  const [summaryBranchId, setSummaryBranchId] = useState("all");
  const effectiveDate = date || today;

  const summaryQuery = useDailySummary({
    date: effectiveDate,
    branchId: summaryBranchId === "all" ? null : summaryBranchId,
  });
  const summary = summaryQuery.data;
  const paymentRows = summary?.byPaymentType ?? [];
  const byCashier = summary?.byCashier ?? [];
  const total = paymentRows.reduce((sum, row) => sum + row.totalRwf, 0);
  const saleCount = paymentRows.reduce((sum, row) => sum + row.saleCount, 0);
  const taxTotal = paymentRows.reduce((sum, row) => sum + row.taxTotalRwf, 0);
  const cashTotal = paymentRows.find((row) => row.paymentMethod === "cash")?.totalRwf ?? 0;
  const ussdTotal = paymentRows.find((row) => row.paymentMethod === "ussd")?.totalRwf ?? 0;
  const average = saleCount > 0 ? Math.round(total / saleCount) : 0;

  // ---------------------------------------------------------------- CSV export
  const exportCsv = useExportSalesCsv();
  const [exportFilters, setExportFilters] = useState<SalesCsvFilters>({
    from: today,
    to: today,
    branchId: "",
    cashierId: "",
    paymentMethod: undefined,
    categoryId: "",
    productId: "",
  });
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  function applyExportPreset(preset: "today" | "yesterday" | "week") {
    const range = presetRange(preset);
    setExportFilters((current) => ({
      ...current,
      from: range.from,
      to: range.to,
      // Keep undefined values out of the query string.
      paymentMethod: current.paymentMethod,
    }));
    setExportNote(null);
    setExportError(null);
  }

  function patchExport(partial: Partial<SalesCsvFilters>) {
    setExportFilters((current) => ({ ...current, ...partial }));
    setExportNote(null);
    setExportError(null);
  }

  function resetExportFilters() {
    setExportFilters({
      from: today,
      to: today,
      branchId: "",
      cashierId: "",
      paymentMethod: undefined,
      categoryId: "",
      productId: "",
    });
    setExportNote(null);
    setExportError(null);
  }

  async function downloadCsv() {
    if (exportFilters.from && exportFilters.to && exportFilters.from > exportFilters.to) {
      setExportError("The “from” date is after the “to” date. Swap them and try again.");
      setExportNote(null);
      return;
    }
    const filters: SalesCsvFilters = {};
    const fromIso = exportFilters.from ? kigaliStartIso(exportFilters.from) : undefined;
    const toIso = exportFilters.to ? kigaliEndIso(exportFilters.to) : undefined;
    if (fromIso) filters.from = fromIso;
    if (toIso) filters.to = toIso;
    if (exportFilters.branchId) filters.branchId = exportFilters.branchId;
    if (exportFilters.cashierId) filters.cashierId = exportFilters.cashierId;
    if (exportFilters.paymentMethod) filters.paymentMethod = exportFilters.paymentMethod;
    if (advanced) {
      if (exportFilters.categoryId) filters.categoryId = exportFilters.categoryId;
      if (exportFilters.productId) filters.productId = exportFilters.productId;
    }

    setExporting(true);
    setExportError(null);
    setExportNote(null);
    try {
      const csv = await exportCsv.mutateAsync(filters);
      const trimmed = csv.trim();
      const rowCount = trimmed === "" ? 0 : Math.max(0, trimmed.split(/\r?\n/).length - 1);
      if (rowCount === 0) {
        setExportError("No sale lines match these filters. Widen the dates or clear a field.");
        return;
      }
      const name = `ntango-sales-${exportFilters.from || "start"}-to-${exportFilters.to || "end"}.csv`;
      downloadTextFile(name, `\uFEFF${csv}`, "text/csv;charset=utf-8");
      setExportNote(`${name} downloaded · ${rowCount} sale ${rowCount === 1 ? "line" : "lines"}.`);
    } catch (caught) {
      setExportError(
        isOfflineError(caught)
          ? "You appear to be offline. Reconnect to export sales."
          : apiErrorMessage(caught, "Could not export the sales CSV."),
      );
    } finally {
      setExporting(false);
    }
  }

  const methodValue: MethodFilter = exportFilters.paymentMethod ?? "all";

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Daily summary"
        description="Synced sales totals for one day, by payment type and cashier. Dates are Kigali time. Sales made offline appear once the till syncs."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[0.8fr_1.2fr_auto] lg:items-end">
          <Field label="Day" htmlFor="rep-date">
            <input
              id="rep-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Branch" htmlFor="rep-branch">
            <select
              id="rep-branch"
              value={summaryBranchId}
              onChange={(event) => setSummaryBranchId(event.target.value)}
              className={inputClass}
            >
              <option value="all">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.status === "active" ? "" : " (closed)"}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap gap-1.5 lg:justify-end lg:pb-0.5">
            {(
              [
                ["today", "Today"],
                ["yesterday", "Yesterday"],
              ] as const
            ).map(([preset, label]) => {
              const target = presetRange(preset).from;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDate(target)}
                  className="h-9 rounded-full border border-line-strong bg-fresh-coat px-3 text-xs font-bold text-ink transition-colors hover:border-ink"
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {summary === undefined ? (
          summaryQuery.status === "loading" ? (
            <div aria-busy="true" aria-live="polite" className="mt-4 space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="skeleton h-24 rounded-[18px]" />
                ))}
              </div>
              <div className="skeleton h-32 rounded-[18px]" />
              <span className="sr-only">Loading the daily summary…</span>
            </div>
          ) : summaryQuery.status === "offline" ? (
            <div className="mt-4">
              <Notice tone="amber">
                You appear to be offline and this day&apos;s summary has not been saved on this device yet.
              </Notice>
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={summaryQuery.refetch}
                  icon={<Icon name="refresh" className="size-4" />}
                >
                  Try again
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <Notice tone="brick">{apiErrorMessage(summaryQuery.error, "Could not load the daily summary.")}</Notice>
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={summaryQuery.refetch}
                  icon={<Icon name="refresh" className="size-4" />}
                >
                  Try again
                </Button>
              </div>
            </div>
          )
        ) : (
          <>
            {summaryQuery.status === "offline" ? (
              <div className="mt-3">
                <Notice tone="amber">Showing the last saved summary on this device. Reconnect to refresh it.</Notice>
              </div>
            ) : null}

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[18px] bg-enamel-green px-4 py-3.5 text-plaster">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/70">Collected</p>
                <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em]">
                  {formatRwf(total)} <span className="text-sm font-bold text-plaster/70">RWF</span>
                </p>
                <p className="mt-2 text-[11px] font-semibold text-plaster/75">
                  {formatDate(summary.date)} · average basket {formatRwf(average)} RWF
                </p>
              </div>
              <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Sales</p>
                <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
                  {saleCount}
                </p>
                <p className="mt-2 text-[11px] font-semibold text-muted">
                  {summaryBranchId === "all"
                    ? "All branches"
                    : (branches.find((branch) => branch.id === summaryBranchId)?.name ?? "Selected branch")}
                </p>
              </div>
              <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Cash</p>
                <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
                  {formatRwf(cashTotal)} <span className="text-sm font-bold text-muted">RWF</span>
                </p>
                <p className="mt-2 text-[11px] font-semibold text-muted">
                  {paymentRows.find((row) => row.paymentMethod === "cash")?.saleCount ?? 0} sales
                </p>
              </div>
              <div className="rounded-[18px] border border-line bg-plaster/45 px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">USSD-QR</p>
                <p className="tnum mt-1 font-display text-3xl font-extrabold leading-none tracking-[-0.02em] text-ink">
                  {formatRwf(ussdTotal)} <span className="text-sm font-bold text-muted">RWF</span>
                </p>
                <p className="mt-2 text-[11px] font-semibold text-muted">
                  {paymentRows.find((row) => row.paymentMethod === "ussd")?.saleCount ?? 0} confirmed by staff
                </p>
              </div>
            </div>

            {saleCount === 0 ? (
              <div className="mt-4">
                <EmptyPanel
                  title="No sales recorded on this day"
                  body="Pick another day or branch. Sales made offline appear here after the till syncs."
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <section aria-label="Payment mix" className="rounded-[18px] border border-line bg-plaster/35 p-4">
                  <h3 className="font-display text-lg font-extrabold text-ink">Payment mix</h3>
                  <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                    <span className="bg-enamel-green" style={{ width: `${(cashTotal / (total || 1)) * 100}%` }} />
                    <span className="bg-amber" style={{ width: `${(ussdTotal / (total || 1)) * 100}%` }} />
                  </div>
                  <ul className="mt-3 divide-y divide-line">
                    {paymentRows.map((row) => (
                      <li key={row.paymentMethod} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                            <span
                              aria-hidden="true"
                              className={cx(
                                "size-2.5 rounded-full",
                                row.paymentMethod === "cash" ? "bg-enamel-green" : "bg-amber",
                              )}
                            />
                            {PAYMENT_LABEL[row.paymentMethod] ?? row.paymentMethod} · {row.saleCount}{" "}
                            {row.saleCount === 1 ? "sale" : "sales"}
                          </p>
                          <p className="tnum text-xs text-muted">Tax reported: {formatRwf(row.taxTotalRwf)} RWF</p>
                        </div>
                        <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(row.totalRwf)} RWF</p>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs leading-snug text-muted">
                    Tax reported in this view: <span className="tnum font-bold text-ink">{formatRwf(taxTotal)} RWF</span>.
                    USSD-QR totals only include payments a cashier confirmed after the payer&apos;s name was entered.
                  </p>
                </section>

                <section aria-label="By cashier" className="rounded-[18px] border border-line bg-plaster/35 p-4">
                  <h3 className="font-display text-lg font-extrabold text-ink">By cashier</h3>
                  {byCashier.length === 0 ? (
                    <p className="mt-2 text-sm text-muted">Nobody has sales on this day.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line">
                      {byCashier.map((row) => (
                        <li key={row.cashierId} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">
                              {row.cashierName ?? users.find((member) => member.id === row.cashierId)?.name ?? "Staff"}
                            </p>
                            <p className="tnum text-xs text-muted">
                              {row.saleCount} {row.saleCount === 1 ? "sale" : "sales"}
                            </p>
                          </div>
                          <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(row.totalRwf)} RWF</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </OwnerCard>

      <OwnerCard
        title="Export CSV"
        description="The server builds one row per sale line with receipt, branch, cashier, customer, payment, item, tax and totals. Opens in Excel or Google Sheets."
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
          <Button size="sm" variant="ghost" className="ml-auto" onClick={resetExportFilters}>
            Reset filters
          </Button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="From" htmlFor="exp-from">
            <input
              id="exp-from"
              type="date"
              value={exportFilters.from ?? ""}
              onChange={(event) => patchExport({ from: event.target.value })}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="To" htmlFor="exp-to">
            <input
              id="exp-to"
              type="date"
              value={exportFilters.to ?? ""}
              onChange={(event) => patchExport({ to: event.target.value })}
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Branch" htmlFor="exp-branch">
            <select
              id="exp-branch"
              value={exportFilters.branchId ?? ""}
              onChange={(event) => patchExport({ branchId: event.target.value })}
              className={inputClass}
            >
              <option value="">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.status === "active" ? "" : " (closed)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cashier" htmlFor="exp-cashier">
            <select
              id="exp-cashier"
              value={exportFilters.cashierId ?? ""}
              onChange={(event) => patchExport({ cashierId: event.target.value })}
              className={inputClass}
            >
              <option value="">All staff</option>
              {users.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.role === "cashier" ? "" : " (owner)"}
                  {member.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment method" htmlFor="exp-method">
            <select
              id="exp-method"
              value={methodValue}
              onChange={(event) =>
                patchExport({
                  paymentMethod: event.target.value === "all" ? undefined : (event.target.value as "cash" | "ussd"),
                })
              }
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
              value={exportFilters.categoryId ?? ""}
              disabled={!advanced}
              onChange={(event) => patchExport({ categoryId: event.target.value })}
              className={cx(inputClass, "disabled:opacity-50")}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Product"
            htmlFor="exp-product"
            hint={advanced ? "Keeps only matching item lines." : "Not included on this plan."}
            className="sm:col-span-2"
          >
            <select
              id="exp-product"
              value={exportFilters.productId ?? ""}
              disabled={!advanced}
              onChange={(event) => patchExport({ productId: event.target.value })}
              className={cx(inputClass, "disabled:opacity-50")}
            >
              <option value="">All products</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                  {product.isActive ? "" : " (archived)"}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {!advanced ? (
          <div className="mt-3">
            <Notice tone="amber">
              Category and product filters are part of the advanced exports add-on. Date, branch, cashier and payment
              filters still work, and nothing stops you selling.
            </Notice>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-plaster px-4 py-3.5">
          <div>
            <p className="text-sm font-extrabold text-ink">Exported from the shop database</p>
            <p className="mt-0.5 text-xs leading-snug text-muted">
              Saved as a UTF-8 CSV downloaded to this device only. Times are server timestamps in UTC; dates are Kigali
              days.
            </p>
          </div>
          <Button size="lg" disabled={exporting} onClick={() => void downloadCsv()} icon={<Icon name="download" className="size-5" />}>
            {exporting ? "Exporting…" : "Download CSV"}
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
