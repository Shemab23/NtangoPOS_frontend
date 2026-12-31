"use client";

import { useState } from "react";
import { useBranches } from "@/api/branches";
import { apiErrorMessage } from "@/api/errors";
import { useProducts } from "@/api/catalogue";
import type { StockMovementDto } from "@/api/schemas";
import { useUsers } from "@/api/staff";
import { useAdjustStock, useMovements, useRestock, useStockLevels } from "@/api/stock";
import { resolveProductGlyph } from "@/data/product-icons";
import { Icon, ProductGlyph } from "@/components/icons";
import { Badge, Button, Field, Notice, Toggle, cx, inputClass } from "@/components/ui";
import { formatQty, formatRwf } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { EmptyPanel, OwnerCard, OwnerQueryBoundary, SavedNote } from "./owner-ui";

type MovementType = StockMovementDto["type"];

const TYPE_LABEL: Record<MovementType, string> = {
  sale: "Sale",
  restock: "Received",
  adjustment: "Adjusted",
  refund: "Refund",
};

const TYPE_TONE: Record<MovementType, "neutral" | "green" | "amber" | "ink"> = {
  sale: "ink",
  restock: "green",
  adjustment: "amber",
  refund: "neutral",
};

/** Parse a signed decimal quantity like "10", "2.5" or "-2". */
function parseQuantity(input: string): number | null {
  const text = input.trim().replace(",", ".");
  if (!/^[-+]?\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function quantityLabel(value: string | number, unit: string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return unit;
  return `${formatQty(Math.round(numeric * 1000))} ${unit}`;
}

/** Stock: per-branch levels derived from movement rows, plus receive / adjust. */
export function StockSection() {
  const branchesQuery = useBranches();
  const usersQuery = useUsers();
  const productsQuery = useProducts();
  const restock = useRestock();
  const adjustStock = useAdjustStock();

  const branches = branchesQuery.data ?? [];
  const branch =
    branches.find((item) => item.id === (branches.find((b) => b.status === "active")?.id ?? "")) ??
    branches[0] ??
    null;

  const [pickedBranchId, setPickedBranchId] = useState<string | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const [productId, setProductId] = useState("");
  const [kind, setKind] = useState<"receive" | "adjust">("receive");
  const [qtyText, setQtyText] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const activeBranch =
    branches.find((item) => item.id === pickedBranchId) ??
    branch;
  const branchId = activeBranch?.id ?? null;

  const levelsQuery = useStockLevels(branchId);
  const movementsQuery = useMovements(branchId);

  const levels = levelsQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const users = usersQuery.data ?? [];

  const effectiveProductId = levels.some((level) => level.productId === productId)
    ? productId
    : (levels[0]?.productId ?? "");
  const selectedLevel = levels.find((level) => level.productId === effectiveProductId);

  const lowCount = levels.filter((level) => level.isLowStock).length;
  const rows = levels
    .filter((level) => !lowOnly || level.isLowStock)
    .slice()
    .sort((a, b) => {
      const aLow = a.isLowStock ? 0 : 1;
      const bLow = b.isLowStock ? 0 : 1;
      return aLow - bLow || a.name.localeCompare(b.name);
    });

  const recent = (movementsQuery.data ?? [])
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 12);

  function productName(id: string) {
    return (
      levels.find((level) => level.productId === id)?.name ??
      products.find((product) => product.id === id)?.name ??
      "Removed product"
    );
  }

  function productUnit(id: string) {
    return (
      levels.find((level) => level.productId === id)?.unitLabel ??
      products.find((product) => product.id === id)?.unitLabel ??
      "pc"
    );
  }

  function staffName(id: string) {
    return users.find((member) => member.id === id)?.name ?? "Staff";
  }

  async function submitMovement() {
    if (!activeBranch) return;
    if (!effectiveProductId) {
      setError("Add an active product in Catalogue & tax first.");
      setSaved(null);
      return;
    }
    const quantity = parseQuantity(qtyText);
    if (quantity === null) {
      setError("Enter a quantity like 2, 10 or 0.5. Use a minus sign (e.g. -1) to adjust stock down.");
      setSaved(null);
      return;
    }
    if (kind === "receive" && quantity <= 0) {
      setError("Receiving stock needs a positive quantity.");
      setSaved(null);
      return;
    }
    if (kind === "adjust" && quantity === 0) {
      setError("An adjustment cannot be zero.");
      setSaved(null);
      return;
    }
    if (reason.trim().length < 3) {
      setError("Add a short reason (at least 3 characters).");
      setSaved(null);
      return;
    }
    try {
      if (kind === "receive") {
        await restock.mutateAsync({
          branchId: activeBranch.id,
          productId: effectiveProductId,
          quantity,
          reason: reason.trim(),
        });
      } else {
        await adjustStock.mutateAsync({
          branchId: activeBranch.id,
          productId: effectiveProductId,
          quantityDelta: quantity,
          reason: reason.trim(),
        });
      }
      const unit = selectedLevel?.unitLabel ?? "pc";
      setSaved(
        `${kind === "receive" ? "Received" : "Adjusted"} ${quantity > 0 ? "+" : ""}${formatQty(
          Math.round(quantity * 1000),
        )} ${unit} of ${selectedLevel?.name ?? "product"} at ${activeBranch.name}.`,
      );
      setQtyText("");
      setReason("");
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not record the stock movement."));
      setSaved(null);
    }
  }

  const busy = restock.isPending || adjustStock.isPending;

  return (
    <OwnerQueryBoundary query={branchesQuery} title="Stock by branch">
      {!activeBranch || !branchId ? (
        <OwnerCard title="Stock by branch">
          <EmptyPanel
            title="No branches yet"
            body="Add a branch in the Branches tab before receiving or adjusting stock."
          />
        </OwnerCard>
      ) : (
        <OwnerQueryBoundary query={levelsQuery} title="Stock by branch">
          <div className="flex flex-col gap-4">
            <OwnerCard
              title="Stock by branch"
              description="Stock is never typed over — it is the sum of movement rows: deliveries, adjustments and sales. Closed branches stay read-only."
              action={
                <div className="flex items-center gap-2 rounded-full border border-line bg-plaster px-3 py-1.5">
                  <span id="low-only-label" className="text-xs font-bold text-ink">
                    Low stock only
                  </span>
                  <Toggle
                    checked={lowOnly}
                    onChange={setLowOnly}
                    label="Show low stock only"
                    describedBy="low-only-label"
                  />
                </div>
              }
            >
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Stock branch">
                {branches.map((item) => {
                  const active = item.id === activeBranch.id;
                  const open = item.status === "active";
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
                      {!open ? <Icon name="lock" className="size-3.5" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <p className="text-sm font-bold text-ink">
                  {activeBranch.name} · {levels.length} products
                </p>
                <p className="text-xs font-semibold text-muted">
                  {lowCount === 0 ? "Nothing is low" : `${lowCount} at or below the low-stock level`}
                  {lowOnly ? " · showing low only" : ""}
                </p>
              </div>

              {rows.length === 0 ? (
                <div className="mt-3">
                  <EmptyPanel
                    title={lowOnly ? "Nothing is low here" : "No active products"}
                    body={
                      lowOnly
                        ? "Switch off “Low stock only” to see every product at this branch."
                        : "Add or restore products in Catalogue & tax first."
                    }
                  />
                </div>
              ) : (
                <ul className="mt-3 grid gap-2 md:grid-cols-2">
                  {rows.map((level) => (
                    <li
                      key={level.productId}
                      className={cx(
                        "flex items-center gap-3 rounded-[16px] border px-3 py-2.5",
                        level.isLowStock ? "border-amber/55 bg-amber-wash/45" : "border-line bg-plaster/40",
                      )}
                    >
                      <span
                        className={cx(
                          "grid size-10 shrink-0 place-items-center rounded-[12px]",
                          level.isLowStock ? "bg-amber text-ink" : "bg-fresh-coat text-enamel-green",
                        )}
                      >
                        <ProductGlyph glyph={resolveProductGlyph(null, level.name)} className="size-6" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold leading-tight text-ink">{level.name}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Low at {formatQty(Math.round(level.lowStockThreshold * 1000))} {level.unitLabel} ·{" "}
                          {formatRwf(level.priceRwf)} RWF / {level.unitLabel}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tnum font-display text-lg font-extrabold leading-none text-ink">
                          {formatQty(Math.round(level.currentStock * 1000))}{" "}
                          <span className="text-xs font-bold text-muted">{level.unitLabel}</span>
                        </p>
                        {level.isLowStock ? (
                          <span className="mt-1 inline-flex rounded-full bg-amber px-2 py-0.5 text-[10px] font-extrabold leading-none text-ink">
                            {level.currentStock <= 0 ? "Out of stock" : "Low stock"}
                          </span>
                        ) : (
                          <span className="mt-1 inline-block text-[10px] font-bold uppercase tracking-[0.08em] text-enamel-green">
                            OK
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </OwnerCard>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <OwnerCard
                title="Record a movement"
                description="Receive a delivery, or adjust after counting, damage or expiry. Every row needs a short reason."
              >
                {activeBranch.status !== "active" ? (
                  <Notice tone="amber">
                    {activeBranch.name} is closed and read-only. Pick an open branch above to move stock; its history
                    stays readable on the right.
                  </Notice>
                ) : (
                  <form
                    className="grid gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submitMovement();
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
                        disabled={levels.length === 0}
                      >
                        {levels.map((level) => (
                          <option key={level.productId} value={level.productId}>
                            {level.name} — {quantityLabel(level.currentStock, level.unitLabel)} on hand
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
                        label={`Quantity (${selectedLevel?.unitLabel ?? "unit"})`}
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
                      <Button type="submit" icon={<Icon name="plus" className="size-4" />} disabled={busy}>
                        {busy ? "Saving…" : kind === "receive" ? "Receive stock" : "Record adjustment"}
                      </Button>
                      <SavedNote message={saved} />
                    </div>
                  </form>
                )}
              </OwnerCard>

              <OwnerCard
                title="Recent movements"
                description={`Latest rows for ${activeBranch.name}. Sales write their own negative rows automatically.`}
              >
                {movementsQuery.data === undefined ? (
                  <div aria-busy="true" aria-live="polite" className="space-y-2">
                    <div className="skeleton h-12 w-full rounded-[14px]" />
                    <div className="skeleton h-12 w-full rounded-[14px]" />
                    <span className="sr-only">Loading stock movements…</span>
                  </div>
                ) : recent.length === 0 ? (
                  <p className="rounded-[16px] border border-dashed border-line-strong bg-plaster/60 px-4 py-6 text-center text-sm text-muted">
                    No stock movements at this branch yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {recent.map((movement) => {
                      const delta = Number(movement.quantityDelta);
                      const unit = productUnit(movement.productId);
                      return (
                        <li key={movement.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={TYPE_TONE[movement.type]}>{TYPE_LABEL[movement.type]}</Badge>
                              <span className="truncate text-sm font-bold text-ink">
                                {productName(movement.productId)}
                              </span>
                            </div>
                            <p className="mt-1 break-words text-xs leading-snug text-muted">
                              {movement.reason} · {staffName(movement.createdByUserId)} ·{" "}
                              {formatDateTime(movement.createdAt)}
                            </p>
                          </div>
                          <span
                            className={cx(
                              "tnum shrink-0 font-display text-base font-extrabold",
                              delta < 0 ? "text-brick" : "text-enamel-deep",
                            )}
                          >
                            {delta > 0 ? "+" : ""}
                            {quantityLabel(movement.quantityDelta, unit)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {movementsQuery.status === "error" ? (
                  <div className="mt-2">
                    <Notice tone="brick">{apiErrorMessage(movementsQuery.error, "Could not load movements.")}</Notice>
                  </div>
                ) : null}
              </OwnerCard>
            </div>
          </div>
        </OwnerQueryBoundary>
      )}
    </OwnerQueryBoundary>
  );
}
