"use client";

import { useState } from "react";
import { Icon, ProductGlyph } from "@/components/icons";
import { Badge, Button, Field, Notice, Toggle, cx, inputClass } from "@/components/ui";
import { formatQty, formatRwf, parseQty } from "@/lib/money";
import { isLowStock, stockLevelsForBranch } from "@/lib/stock";
import { formatDateTime } from "@/lib/time";
import type { StockMovementKind } from "@/lib/types";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";

const KIND_LABEL: Record<StockMovementKind, string> = {
  opening: "Opening",
  receive: "Received",
  adjust: "Adjusted",
  sale: "Sale",
};

const KIND_TONE: Record<StockMovementKind, "neutral" | "green" | "amber" | "ink"> = {
  opening: "neutral",
  receive: "green",
  adjust: "amber",
  sale: "ink",
};

/** Parse a stock quantity that may carry a leading minus sign (for adjustments). */
function parseSignedQty(input: string): number | null {
  const text = input.trim().replace(",", ".");
  const negative = text.startsWith("-");
  const magnitude = parseQty(text.replace(/^[-+]/, ""));
  if (magnitude === null) return null;
  return negative ? -magnitude : magnitude;
}

/** Stock: per-branch levels derived from movement rows, plus receive / adjust. */
export function StockSection() {
  const { state, store } = usePos();
  const [pickedBranchId, setPickedBranchId] = useState(state.activeBranchId);
  const [lowOnly, setLowOnly] = useState(false);
  const [productId, setProductId] = useState(state.products.find((p) => p.active)?.id ?? "");
  const [kind, setKind] = useState<"receive" | "adjust">("receive");
  const [qtyText, setQtyText] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const branch = state.branches.find((b) => b.id === pickedBranchId) ?? state.branches[0];
  const activeProducts = state.products.filter((product) => product.active);
  const effectiveProductId = activeProducts.some((p) => p.id === productId)
    ? productId
    : (activeProducts[0]?.id ?? "");
  const selectedProduct = activeProducts.find((p) => p.id === effectiveProductId);
  const levels = stockLevelsForBranch(state.stockMovements, branch.id);

  const rows = activeProducts
    .map((product) => ({ product, level: levels[product.id] ?? 0 }))
    .filter((row) => !lowOnly || isLowStock(row.level, row.product))
    .sort((a, b) => {
      const aLow = isLowStock(a.level, a.product) ? 0 : 1;
      const bLow = isLowStock(b.level, b.product) ? 0 : 1;
      return aLow - bLow || a.product.name.localeCompare(b.product.name);
    });

  const lowCount = activeProducts.filter((product) => isLowStock(levels[product.id] ?? 0, product)).length;

  const recent = state.stockMovements
    .filter((movement) => movement.branchId === branch.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 12);

  function productName(id: string) {
    return state.products.find((product) => product.id === id)?.name ?? "Removed product";
  }

  function productUnit(id: string) {
    return state.products.find((product) => product.id === id)?.unit ?? "pc";
  }

  function staffName(id: string) {
    return state.staff.find((member) => member.id === id)?.name ?? "Staff";
  }

  function submitMovement() {
    const qtyMilli = parseSignedQty(qtyText);
    if (qtyMilli === null) {
      setError("Enter a quantity like 2, 10 or 0.5. Use a minus sign (e.g. -1) to adjust stock down.");
      setSaved(null);
      return;
    }
    const result = store.recordMovement({
      branchId: branch.id,
      productId: effectiveProductId,
      kind,
      qtyMilli,
      reason,
    });
    if (result.ok) {
      const unit = selectedProduct?.unit ?? "pc";
      setSaved(
        `${kind === "receive" ? "Received" : "Adjusted"} ${qtyMilli > 0 ? "+" : ""}${formatQty(qtyMilli)} ${unit} of ${
          selectedProduct?.name ?? "product"
        } at ${branch.name}.`,
      );
      setQtyText("");
      setReason("");
      setError(null);
    } else {
      setError(result.error);
      setSaved(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Stock by branch"
        description="Stock is never typed over — it is the sum of movement rows: opening counts, deliveries, adjustments and sales. Closed branches stay read-only."
        action={
          <div className="flex items-center gap-2 rounded-full border border-line bg-plaster px-3 py-1.5">
            <span id="low-only-label" className="text-xs font-bold text-ink">
              Low stock only
            </span>
            <Toggle checked={lowOnly} onChange={setLowOnly} label="Show low stock only" describedBy="low-only-label" />
          </div>
        }
      >
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Stock branch">
          {state.branches.map((item) => {
            const active = item.id === branch.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setPickedBranchId(item.id);
                  setSaved(null);
                  setError(null);
                }}
                className={cx(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition-colors",
                  active ? "border-ink bg-ink text-plaster" : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                )}
              >
                {item.name}
                <span className={cx("font-mono text-[11px]", active ? "text-plaster/65" : "text-muted")}>{item.code}</span>
                {!item.open ? <Icon name="lock" className="size-3.5" /> : null}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
          <p className="text-sm font-bold text-ink">
            {branch.name} · {activeProducts.length} products
          </p>
          <p className="text-xs font-semibold text-muted">
            {lowCount === 0 ? "Nothing is low" : `${lowCount} at or below the low-stock level`}
            {lowOnly ? " · showing low only" : ""}
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="mt-3 rounded-[18px] border border-dashed border-line-strong bg-plaster/60 px-5 py-8 text-center">
            <p className="font-display text-lg font-bold text-ink">
              {lowOnly ? "Nothing is low here" : "No active products"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {lowOnly
                ? "Switch off “Low stock only” to see every product at this branch."
                : "Add or restore products in Catalogue & tax first."}
            </p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {rows.map(({ product, level }) => {
              const low = isLowStock(level, product);
              return (
                <li
                  key={product.id}
                  className={cx(
                    "flex items-center gap-3 rounded-[16px] border px-3 py-2.5",
                    low ? "border-amber/55 bg-amber-wash/45" : "border-line bg-plaster/40",
                  )}
                >
                  <span
                    className={cx(
                      "grid size-10 shrink-0 place-items-center rounded-[12px]",
                      low ? "bg-amber text-ink" : "bg-fresh-coat text-enamel-green",
                    )}
                  >
                    <ProductGlyph glyph={product.glyph} className="size-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold leading-tight text-ink">{product.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Low at {product.lowStock} {product.unit} · {formatRwf(product.price)} RWF / {product.unit}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tnum font-display text-lg font-extrabold leading-none text-ink">
                      {formatQty(level)} <span className="text-xs font-bold text-muted">{product.unit}</span>
                    </p>
                    {low ? (
                      <span className="mt-1 inline-flex rounded-full bg-amber px-2 py-0.5 text-[10px] font-extrabold leading-none text-ink">
                        {level <= 0 ? "Out of stock" : "Low stock"}
                      </span>
                    ) : (
                      <span className="mt-1 inline-block text-[10px] font-bold uppercase tracking-[0.08em] text-enamel-green">
                        OK
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </OwnerCard>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <OwnerCard
          title="Record a movement"
          description="Receive a delivery, or adjust after counting, damage or expiry. Every row needs a short reason."
        >
          {!branch.open ? (
            <Notice tone="amber">
              {branch.name} is closed and read-only. Pick an open branch above to move stock; its history stays
              readable on the right.
            </Notice>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                submitMovement();
              }}
            >
              <Field label="Product" htmlFor="mv-product">
                <select
                  id="mv-product"
                  value={effectiveProductId}
                  onChange={(event) => {
                    setProductId(event.target.value);
                    setError(null);
                  }}
                  className={inputClass}
                >
                  {activeProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatQty(levels[product.id] ?? 0)} {product.unit} on hand
                    </option>
                  ))}
                </select>
              </Field>

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Movement type</p>
                <div
                  className="mt-1.5 inline-flex rounded-full border border-line-strong bg-plaster p-1"
                  role="group"
                  aria-label="Movement type"
                >
                  {(
                    [
                      ["receive", "Receive delivery"],
                      ["adjust", "Adjust count"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={kind === value}
                      onClick={() => {
                        setKind(value);
                        setError(null);
                      }}
                      className={cx(
                        "h-9 rounded-full px-3.5 text-sm font-bold transition-colors",
                        kind === value ? "bg-ink text-plaster" : "text-ink hover:bg-fresh-coat",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs leading-snug text-muted">
                  {kind === "receive"
                    ? "Adds stock. Enter a positive quantity."
                    : "Correction after a count: positive adds, negative removes (e.g. -2 for breakage)."}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-[0.7fr_1.3fr]">
                <Field
                  label={`Quantity (${selectedProduct?.unit ?? "unit"})`}
                  htmlFor="mv-qty"
                  hint={kind === "adjust" ? "May be negative" : "e.g. 10 or 2.5"}
                >
                  <input
                    id="mv-qty"
                    value={qtyText}
                    inputMode="decimal"
                    autoComplete="off"
                    onChange={(event) => {
                      setQtyText(event.target.value.replace(/[^0-9.,-]/g, "").slice(0, 9));
                      setError(null);
                    }}
                    placeholder={kind === "adjust" ? "-2" : "10"}
                    className={cx(inputClass, "tnum font-display text-lg font-bold")}
                  />
                </Field>
                <Field label="Reason" htmlFor="mv-reason">
                  <input
                    id="mv-reason"
                    value={reason}
                    autoComplete="off"
                    onChange={(event) => {
                      setReason(event.target.value);
                      setError(null);
                    }}
                    placeholder={kind === "receive" ? "e.g. Delivery from supplier" : "e.g. Stock count, 2 broken"}
                    className={inputClass}
                  />
                </Field>
              </div>

              {error ? <Notice tone="brick">{error}</Notice> : null}

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" icon={<Icon name="plus" className="size-4" />}>
                  {kind === "receive" ? "Receive stock" : "Record adjustment"}
                </Button>
                <SavedNote message={saved} />
              </div>
            </form>
          )}
        </OwnerCard>

        <OwnerCard
          title="Recent movements"
          description={`Latest rows for ${branch.name}. Sales write their own negative rows automatically.`}
        >
          {recent.length === 0 ? (
            <p className="rounded-[16px] border border-dashed border-line-strong bg-plaster/60 px-4 py-6 text-center text-sm text-muted">
              No stock movements at this branch yet.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((movement) => (
                <li key={movement.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={KIND_TONE[movement.kind]}>{KIND_LABEL[movement.kind]}</Badge>
                      <span className="truncate text-sm font-bold text-ink">{productName(movement.productId)}</span>
                    </div>
                    <p className="mt-1 break-words text-xs leading-snug text-muted">
                      {movement.reason} · {staffName(movement.byStaffId)} · {formatDateTime(movement.at)}
                    </p>
                  </div>
                  <span
                    className={cx(
                      "tnum shrink-0 font-display text-base font-extrabold",
                      movement.qtyMilli < 0 ? "text-brick" : "text-enamel-deep",
                    )}
                  >
                    {movement.qtyMilli > 0 ? "+" : ""}
                    {formatQty(movement.qtyMilli)}{" "}
                    <span className="text-xs font-bold text-muted">{productUnit(movement.productId)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </OwnerCard>
      </div>
    </div>
  );
}
