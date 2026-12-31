"use client";

import { useState } from "react";
import { Icon, ProductGlyph } from "@/components/icons";
import { NameAutocomplete } from "@/components/name-autocomplete";
import { Button, cx } from "@/components/ui";
import { computeCartTotals, loyaltyRuleSentence } from "@/lib/cart";
import { formatQty, formatRwf } from "@/lib/money";
import { customerForPricing, findCustomer } from "@/lib/sales";
import type { CartLine } from "@/lib/types";
import { usePos } from "@/state/pos-store";

/**
 * Live cart. In "panel" mode it is the right-hand till column with a carved
 * top-right bite holding the item-count disc; in "sheet" mode it sits inside
 * the mobile cart bottom sheet.
 */
export function CartPanel({
  variant = "panel",
  onCash,
  onUssd,
  onEditLine,
}: {
  variant?: "panel" | "sheet";
  onCash: () => void;
  onUssd: () => void;
  onEditLine: (line: CartLine) => void;
}) {
  const { state, store } = usePos();
  const [editingCustomer, setEditingCustomer] = useState(false);

  const totals = computeCartTotals(state.cart, {
    loyalty: state.loyalty,
    customer: customerForPricing(state.customers, state.cartCustomer),
  });
  const customer = findCustomer(state.customers, state.cartCustomer);
  const branch = state.branches.find((b) => b.id === state.activeBranchId);
  const cashier = state.staff.find((member) => member.id === state.cashierId);
  const empty = totals.itemCount === 0;

  return (
    <section
      aria-label="Cart"
      className={cx(
        "flex w-full flex-col",
        variant === "panel" && "h-full overflow-hidden rounded-[24px] border border-line bg-fresh-coat",
      )}
    >
      {variant === "panel" ? (
        <header className="relative flex min-h-[72px] shrink-0 items-center justify-between gap-3 pl-4 pr-[88px]">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold leading-none text-ink">Cart</h2>
            <p className="mt-1.5 truncate text-xs font-semibold text-muted">
              {cashier?.name ?? "Cashier"} · {branch?.name ?? "Branch"}
            </p>
          </div>
          {!empty ? (
            <button
              type="button"
              onClick={() => store.clearCart()}
              className="shrink-0 rounded-full px-2 py-1.5 text-xs font-bold text-muted underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink"
            >
              Clear
            </button>
          ) : null}
          {/* Carved top-right bite: the surface gives way around the count disc. */}
          <span
            aria-hidden="true"
            className="absolute -right-px -top-px size-[73px] rounded-bl-[22px] bg-plaster"
          />
          <span
            aria-hidden="true"
            className="absolute right-3 top-3 grid size-12 place-items-center rounded-full bg-enamel-green font-display text-lg font-extrabold leading-none text-plaster"
          >
            {totals.itemCount}
          </span>
          <span className="sr-only">{totals.itemCount} lines in cart</span>
        </header>
      ) : null}

      <div className={cx("px-4", variant === "panel" && "min-h-0 flex-1 overflow-y-auto")}>
        {empty ? (
          <div className="flex flex-col items-center px-2 py-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-plaster text-enamel-green">
              <ProductGlyph glyph="bag" className="size-9" />
            </span>
            <p className="mt-3 font-display text-xl font-extrabold text-ink">Cart is empty</p>
            <p className="mt-1 max-w-[230px] text-sm leading-snug text-muted">
              Tap a product to start a sale. Weighted items open a quantity pad.
            </p>
            <p className="mt-4 rounded-full bg-plaster px-3 py-1.5 text-xs font-semibold text-muted">
              Each line rounds up to 100 RWF
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {totals.lines.map((line) => (
              <li key={line.productId} className="flex items-start gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-plaster text-enamel-green">
                  <ProductGlyph glyph={line.glyph} className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold leading-tight text-ink">{line.name}</p>
                    <p className="tnum shrink-0 text-sm font-extrabold text-ink">{formatRwf(line.lineTotal)}</p>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onEditLine(line)}
                      aria-label={`Edit quantity of ${line.name}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-plaster px-2.5 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-line/60"
                    >
                      {formatQty(line.qtyMilli)} {line.unit} × {formatRwf(line.unitPrice)}
                      <Icon name="edit" className="size-3 text-muted" />
                    </button>
                    <div className="inline-flex items-center rounded-full border border-line bg-fresh-coat">
                      <button
                        type="button"
                        aria-label={`Decrease ${line.name}`}
                        onClick={() => store.stepCartQty(line.productId, -1)}
                        className="grid size-10 place-items-center rounded-full text-ink transition-colors hover:bg-plaster"
                      >
                        <Icon name="minus" className="size-3.5" />
                      </button>
                      <span className="tnum min-w-8 text-center text-xs font-extrabold text-ink">
                        {formatQty(line.qtyMilli)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${line.name}`}
                        onClick={() => store.stepCartQty(line.productId, 1)}
                        className="grid size-10 place-items-center rounded-full text-ink transition-colors hover:bg-plaster"
                      >
                        <Icon name="plus" className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!empty ? (
        <div className="px-4 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            {state.cartCustomer ? (
              <>
                <span className="inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-line bg-plaster px-3 text-xs font-bold text-ink">
                  <Icon name="user" className="size-3.5 shrink-0 text-enamel-green" />
                  <span className="max-w-[150px] truncate">{state.cartCustomer}</span>
                  <span className="tnum shrink-0 text-muted">
                    {customer ? `· ${customer.marks} marks` : "· new"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingCustomer((value) => !value)}
                  className="rounded-full px-2 py-1.5 text-xs font-bold text-muted underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink"
                >
                  {editingCustomer ? "Done" : "Change"}
                </button>
                <button
                  type="button"
                  aria-label="Remove customer from cart"
                  onClick={() => {
                    store.setCartCustomer(null);
                    setEditingCustomer(false);
                  }}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditingCustomer((value) => !value)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-plaster"
              >
                <Icon name="user" className="size-3.5 text-enamel-green" />
                Add customer for loyalty
              </button>
            )}
          </div>
          {editingCustomer ? (
            <div className="mt-2">
              <NameAutocomplete
                value={state.cartCustomer ?? ""}
                onChange={(name) => store.setCartCustomer(name)}
                customers={state.customers}
                placeholder="Type or pick a customer name"
                ariaLabel="Customer name for this sale"
              />
              <p className="mt-1.5 text-xs leading-snug text-muted">{loyaltyRuleSentence(state.loyalty)}</p>
              {totals.loyaltyApplied ? (
                <p className="mt-1 text-xs font-bold text-enamel-deep">
                  {totals.loyaltyLabel} applied — −{formatRwf(totals.discount)} RWF off this basket.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {!empty ? (
        <div
          className={cx(
            variant === "panel"
              ? "shrink-0 border-t border-line px-4 pb-4 pt-3"
              : "sticky bottom-0 -mx-5 mt-3 border-t border-line bg-fresh-coat px-5 pb-1 pt-3",
          )}
        >
          <dl className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">
                Subtotal · {totals.itemCount} {totals.itemCount === 1 ? "line" : "lines"}
              </dt>
              <dd className="tnum font-bold text-ink">{formatRwf(totals.subtotal)}</dd>
            </div>
            {totals.discount > 0 ? (
              <div className="flex items-center justify-between gap-3 text-enamel-deep">
                <dt className="font-bold">{totals.loyaltyLabel} off</dt>
                <dd className="tnum font-bold">−{formatRwf(totals.discount)}</dd>
              </div>
            ) : null}
            {totals.taxBreakdown
              .filter((row) => row.mode === "inclusive" && row.tax > 0)
              .map((row) => (
                <div key={`${row.name}-${row.rate}`} className="flex items-center justify-between gap-3 text-xs text-muted">
                  <dt>{row.name} included</dt>
                  <dd className="tnum font-semibold">{formatRwf(row.tax)}</dd>
                </div>
              ))}
            {totals.taxAdded > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Tax added at checkout</dt>
                <dd className="tnum font-bold text-ink">+{formatRwf(totals.taxAdded)}</dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Total to pay</p>
              <p className="tnum font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">
                {formatRwf(totals.total)} <span className="text-base font-bold text-muted">RWF</span>
              </p>
            </div>
            <p className="pb-1 text-right text-[11px] leading-tight text-muted">
              {totals.taxIncluded > 0 ? (
                <>
                  Tax included
                  <br />
                  <span className="tnum font-bold text-ink">{formatRwf(totals.taxIncluded)} RWF</span>
                </>
              ) : totals.discount > 0 ? (
                <>
                  You saved
                  <br />
                  <span className="tnum font-bold text-enamel-deep">{formatRwf(totals.discount)} RWF</span>
                </>
              ) : (
                <>
                  Price in
                  <br />
                  <span className="font-bold text-ink">RWF</span>
                </>
              )}
            </p>
          </div>

          <div className="mt-3 grid grid-cols-[1.25fr_1fr] gap-2">
            <Button size="lg" onClick={onCash} icon={<Icon name="cash" className="size-5" />}>
              Cash
            </Button>
            <Button size="lg" variant="secondary" onClick={onUssd} icon={<Icon name="qr" className="size-5" />}>
              USSD QR
            </Button>
          </div>
          <p className="mt-2 text-center text-[11px] leading-snug text-muted">
            Cash and USSD payments are confirmed by you — nothing is verified automatically.
          </p>
        </div>
      ) : null}
    </section>
  );
}
