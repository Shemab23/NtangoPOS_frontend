"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, buttonClass, cx } from "@/components/ui";
import { formatQty, formatRwf } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { usePos } from "@/state/pos-store";

type PaperWidth = "58" | "80";

/**
 * Thermal-ready receipt. On screen the slip sits on plaster for review; Print
 * only calls the browser print dialog with 58 mm / 80 mm print CSS.
 */
export function ReceiptClient({ saleId }: { saleId: string }) {
  const { state } = usePos();
  const [width, setWidth] = useState<PaperWidth>("80");

  const sale = state.sales.find((item) => item.id === saleId);

  if (!sale) {
    return (
      <main id="main" className="mx-auto max-w-xl px-4 py-10">
        <div className="rounded-[24px] border border-line bg-fresh-coat p-6 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-wash text-amber-ink">
            <Icon name="receipt" className="size-6" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">
            {state.hydrated ? "Receipt not found" : "Finding receipt…"}
          </h1>
          {state.hydrated ? (
            <>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-snug text-muted">
                Receipts are stored on the device that made the sale. This one is not on this device.
              </p>
              <Link href="/till" className={buttonClass("primary", "lg", "mt-5")}>
                Back to till
              </Link>
            </>
          ) : null}
        </div>
      </main>
    );
  }

  const settings = state.receiptSettings;
  const exemptBase = sale.taxBreakdown
    .filter((row) => row.rate === 0)
    .reduce((sum, row) => sum + row.base, 0);
  const taxedRows = sale.taxBreakdown.filter((row) => row.tax > 0);

  return (
    <main id="main" className="min-h-dvh bg-plaster">
      <div className="no-print mx-auto max-w-[860px] px-4 pb-3 pt-3 sm:pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/till"
            className="inline-flex h-11 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-ink transition-colors hover:text-enamel-green"
          >
            <Icon name="chevron-left" className="size-5" />
            Back to till
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex h-11 items-center rounded-full border border-line-strong bg-fresh-coat p-1"
              role="group"
              aria-label="Receipt paper width"
            >
              {(["58", "80"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={width === option}
                  onClick={() => setWidth(option)}
                  className={cx(
                    "h-9 rounded-full px-3.5 text-sm font-bold transition-colors",
                    width === option ? "bg-ink text-plaster" : "text-ink hover:bg-plaster",
                  )}
                >
                  {option} mm
                </button>
              ))}
            </div>
            <Button size="md" className="h-11" onClick={() => window.print()} icon={<Icon name="print" className="size-4" />}>
              Print receipt
            </Button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs leading-snug text-muted">
            Print opens your browser&apos;s print dialog. Pick 58 mm or 80 mm paper and turn off headers and footers.
          </p>
          {sale.synced ? (
            <Badge tone="green">
              <Icon name="check" className="size-3.5" />
              Synced
            </Badge>
          ) : (
            <Badge tone="amber">
              <Icon name="wifi-off" className="size-3.5" />
              Saved offline · waiting to sync
            </Badge>
          )}
        </div>
      </div>

      <div className="receipt-stage flex min-h-[60dvh] justify-center px-3 pb-10">
        <article
          aria-label={`Receipt ${sale.receiptNo}`}
          className="receipt-paper mx-auto h-fit bg-white px-5 py-6 font-mono text-[11px] leading-[1.45] text-ink shadow-[0_12px_34px_rgba(20,25,23,0.14)]"
          style={{ width: width === "80" ? "80mm" : "58mm" }}
        >
          <header className="text-center">
            {settings.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logoDataUrl} alt="" className="mx-auto mb-2 h-12 w-auto max-w-[70%] object-contain" />
            ) : null}
            <h1 className="break-words font-display text-[22px] font-extrabold uppercase leading-[1.05] tracking-[-0.02em]">
              {settings.shopName}
            </h1>
            {settings.headerLine ? (
              <p className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{settings.headerLine}</p>
            ) : null}
            <div className="mt-2 space-y-0.5 text-[10px] leading-snug text-muted">
              <p>{sale.branchName} branch</p>
              {settings.address ? <p>{settings.address}</p> : null}
              {settings.phone ? <p>Tel {settings.phone}</p> : null}
              {settings.showTin && settings.tin ? <p>TIN {settings.tin}</p> : null}
            </div>
          </header>

          <div className="my-3 border-t border-dashed border-ink/40" />

          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[10px]">
            <dt className="text-muted">Receipt</dt>
            <dd className="tnum text-right font-bold">{sale.receiptNo}</dd>
            <dt className="text-muted">Date</dt>
            <dd className="tnum text-right">{formatDateTime(sale.createdAt)}</dd>
            {settings.showCashier ? (
              <>
                <dt className="text-muted">Cashier</dt>
                <dd className="text-right">{sale.cashierName}</dd>
              </>
            ) : null}
            {sale.customerName ? (
              <>
                <dt className="text-muted">Customer</dt>
                <dd className="text-right font-bold">{sale.customerName}</dd>
              </>
            ) : null}
          </dl>

          <div className="my-3 border-t border-dashed border-ink/40" />

          <ul className="space-y-2">
            {sale.lines.map((line) => (
              <li key={line.productId}>
                <div className="flex items-start justify-between gap-2 text-[11px] font-bold">
                  <span className="break-words">{line.name}</span>
                  <span className="tnum shrink-0">{formatRwf(line.lineTotal)}</span>
                </div>
                <p className="tnum text-[10px] text-muted">
                  {formatQty(line.qtyMilli)} {line.unit} × {formatRwf(line.unitPrice)}
                  {line.taxRate > 0 ? ` · ${line.taxName}` : " · exempt"}
                </p>
              </li>
            ))}
          </ul>

          <div className="my-3 border-t border-dashed border-ink/40" />

          <dl className="space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt>Subtotal</dt>
              <dd className="tnum">{formatRwf(sale.subtotal)}</dd>
            </div>
            {sale.discount > 0 ? (
              <div className="flex justify-between gap-2 font-bold">
                <dt>{sale.loyaltyLabel ?? "Discount"}</dt>
                <dd className="tnum">−{formatRwf(sale.discount)}</dd>
              </div>
            ) : null}
            {sale.taxAdded > 0 ? (
              <div className="flex justify-between gap-2">
                <dt>Tax added</dt>
                <dd className="tnum">+{formatRwf(sale.taxAdded)}</dd>
              </div>
            ) : null}
            {settings.showTax
              ? taxedRows.map((row) => (
                  <div key={`${row.name}-${row.rate}-${row.mode}`} className="flex justify-between gap-2 text-[10px] text-muted">
                    <dt>
                      {row.name} {row.mode === "inclusive" ? "included" : "added"}
                    </dt>
                    <dd className="tnum">{formatRwf(row.tax)}</dd>
                  </div>
                ))
              : null}
            {settings.showTax && exemptBase > 0 ? (
              <div className="flex justify-between gap-2 text-[10px] text-muted">
                <dt>Exempt items</dt>
                <dd className="tnum">{formatRwf(exemptBase)}</dd>
              </div>
            ) : null}
          </dl>

          <div className="my-3 border-t-2 border-ink" />

          <div className="flex items-end justify-between gap-2">
            <span className="font-display text-base font-extrabold uppercase tracking-[-0.01em]">Total</span>
            <span className="tnum font-display text-[26px] font-extrabold leading-none tracking-[-0.02em]">
              {formatRwf(sale.total)} <span className="text-xs font-bold">RWF</span>
            </span>
          </div>

          <div className="my-3 border-t border-dashed border-ink/40" />

          <dl className="space-y-1 text-[10px]">
            {sale.payment.method === "cash" ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Paid · Cash</dt>
                  <dd className="tnum font-bold">{formatRwf(sale.payment.received)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Change</dt>
                  <dd className="tnum font-bold">{formatRwf(sale.payment.change)}</dd>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Paid · {sale.payment.channelLabel}</dt>
                  <dd className="tnum font-bold">{formatRwf(sale.total)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Payer</dt>
                  <dd className="text-right font-bold">{sale.payment.payerName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Account</dt>
                  <dd className="text-right">{sale.payment.accountName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Confirmed</dt>
                  <dd className="tnum text-right">{formatDateTime(sale.payment.confirmedAt)}</dd>
                </div>
              </>
            )}
            {sale.marksAfter !== null && sale.customerName ? (
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Loyalty</dt>
                <dd className="text-right font-bold">
                  +1 mark · {sale.marksAfter} total
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="my-3 border-t border-dashed border-ink/40" />

          <footer className="text-center">
            {settings.footerLine ? <p className="font-display text-sm font-bold leading-snug">{settings.footerLine}</p> : null}
            <p className="mt-1.5 text-[9px] leading-snug text-muted">NtangoPOS receipt · not an EBM/EIS fiscal invoice</p>
          </footer>
        </article>
      </div>
    </main>
  );
}
