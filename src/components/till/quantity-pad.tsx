"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Sheet, cx } from "@/components/ui";
import { formatQty, formatRwf, isFractionalUnit, lineTotal, parseQty } from "@/lib/money";
import type { GlyphKey, Unit } from "@/lib/types";

export interface PadTarget {
  mode: "add" | "edit";
  productId: string;
  name: string;
  unit: Unit;
  unitPrice: number;
  glyph: GlyphKey;
  initialQtyMilli: number;
  inCartQtyMilli: number;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;

/** Thumb-friendly quantity pad for fractional units and exact cart edits. */
export function QuantityPad({
  target,
  onApply,
  onRemove,
  onClose,
}: {
  target: PadTarget;
  onApply: (qtyMilli: number) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const fractional = isFractionalUnit(target.unit);
  const [entry, setEntry] = useState(formatQty(target.initialQtyMilli));
  // The pad opens with a sensible default quantity; the first digit typed
  // replaces it instead of appending (so "2" means 2 kg, not 0.52 kg).
  const [fresh, setFresh] = useState(true);

  const parsed = parseQty(entry);
  const price = parsed !== null ? lineTotal(target.unitPrice, parsed) : 0;
  const rawRwf = parsed !== null ? (target.unitPrice * parsed) / 1000 : 0;
  const roundedUp = parsed !== null && price !== rawRwf;
  const chips = fractional ? ["0.25", "0.5", "1", "2"] : ["1", "2", "5", "10"];

  function pushKey(key: string) {
    if (key === "." && (!fractional || (!fresh && entry.includes(".")))) return;
    let next: string;
    if (fresh) next = key === "." ? "0." : key;
    else if (entry === "") next = key === "." ? "0." : key;
    else if (entry === "0" && key !== ".") next = key;
    else next = entry + key;
    if (!/^\d{0,5}(\.\d{0,3})?$/.test(next)) return;
    setEntry(next);
    setFresh(false);
  }

  function apply() {
    if (parsed === null) return;
    onApply(parsed);
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={target.name}
      subtitle={`${formatRwf(target.unitPrice)} RWF per ${target.unit}${fractional ? " · sold by fraction" : ""}`}
    >
      <div className="flex items-center justify-between gap-3 rounded-[18px] bg-ink px-4 py-3.5 text-plaster">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/65">
            Quantity ({target.unit})
          </p>
          <p className="tnum mt-1 font-display text-4xl font-extrabold leading-none tracking-[-0.02em]">
            {entry === "" ? "0" : entry}
            <span className="ml-1 text-lg font-bold text-plaster/65">{target.unit}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/65">Line total</p>
          <p className="tnum mt-1 font-display text-2xl font-extrabold leading-none">
            {formatRwf(price)} <span className="text-sm font-bold text-plaster/65">RWF</span>
          </p>
          {roundedUp ? <p className="mt-1.5 text-[11px] font-semibold text-amber">rounded up to 100</p> : null}
        </div>
      </div>

      {target.mode === "add" && target.inCartQtyMilli > 0 ? (
        <p className="mt-2.5 text-xs leading-snug text-muted">
          Already in cart: {formatQty(target.inCartQtyMilli)} {target.unit}. Adding will increase that line.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              setEntry(chip);
              setFresh(true);
            }}
            className={cx(
              "h-10 rounded-full border px-3.5 text-sm font-bold transition-colors",
              entry === chip
                ? "border-ink bg-ink text-plaster"
                : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
            )}
          >
            {chip} {target.unit}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Quantity keypad">
        {KEYS.map((key) =>
          key === "back" ? (
            <button
              key={key}
              type="button"
              aria-label="Backspace"
              onClick={() => {
                setEntry(entry.slice(0, -1));
                setFresh(false);
              }}
              className="grid h-14 place-items-center rounded-[14px] border border-line bg-fresh-coat text-ink transition-colors hover:border-ink active:bg-line/50"
            >
              <Icon name="backspace" className="size-6" />
            </button>
          ) : (
            <button
              key={key}
              type="button"
              disabled={key === "." && !fractional}
              aria-label={key === "." ? "Decimal point" : key}
              onClick={() => pushKey(key)}
              className="tnum grid h-14 place-items-center rounded-[14px] border border-line bg-fresh-coat font-display text-2xl font-bold text-ink transition-colors hover:border-ink active:bg-line/50 disabled:opacity-30"
            >
              {key}
            </button>
          ),
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <Button size="lg" fullWidth disabled={parsed === null} onClick={apply}>
          {target.mode === "add" ? `Add to cart · ${formatRwf(price)} RWF` : `Update quantity · ${formatRwf(price)} RWF`}
        </Button>
        {target.mode === "edit" && onRemove ? (
          <Button
            variant="danger"
            fullWidth
            icon={<Icon name="trash" className="size-4" />}
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            Remove from cart
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
