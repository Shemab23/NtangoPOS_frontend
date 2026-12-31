"use client";

import { useState } from "react";
import { Icon, ProductGlyph } from "@/components/icons";
import {
  Badge,
  Button,
  Field,
  Notice,
  Sheet,
  Toggle,
  cx,
  inputClass,
} from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { UNITS, type GlyphKey, type Product, type TaxGroup, type TaxMode, type Unit } from "@/lib/types";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";

const GLYPH_CHOICES: Array<{ key: GlyphKey; label: string }> = [
  { key: "sack", label: "Sack" },
  { key: "bag", label: "Bag" },
  { key: "bottle", label: "Bottle" },
  { key: "cube", label: "Box" },
  { key: "beans", label: "Beans" },
  { key: "potato", label: "Potatoes" },
  { key: "tomato", label: "Tomatoes" },
  { key: "onion", label: "Onions" },
  { key: "banana", label: "Bananas" },
  { key: "eggs", label: "Eggs" },
  { key: "milk", label: "Milk" },
  { key: "soap", label: "Soap" },
  { key: "roll", label: "Paper roll" },
  { key: "candle", label: "Candle" },
];

/** Catalogue & tax: products, tax groups and bulk tax assignment. */
export function CatalogueSection() {
  const { state, store } = usePos();
  const [view, setView] = useState<"products" | "tax">("products");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTaxId, setBulkTaxId] = useState(state.taxGroups[0]?.id ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [taxFormOpen, setTaxFormOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<TaxGroup | null>(null);

  const categoryName = (id: string) => state.categories.find((c) => c.id === id)?.name ?? "Uncategorised";
  const taxFor = (id: string) => state.taxGroups.find((t) => t.id === id);
  const effectiveBulkTax = state.taxGroups.some((t) => t.id === bulkTaxId)
    ? bulkTaxId
    : (state.taxGroups[0]?.id ?? "");

  const trimmed = query.trim().toLowerCase();
  const visibleProducts = state.products.filter((product) => {
    if (statusFilter === "active" && !product.active) return false;
    if (statusFilter === "archived" && product.active) return false;
    if (categoryFilter !== "all" && product.categoryId !== categoryFilter) return false;
    if (trimmed && !product.name.toLowerCase().includes(trimmed)) return false;
    return true;
  });

  function toggleSelected(productId: string) {
    setBulkError(null);
    setSelectedIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId],
    );
  }

  function assignTax() {
    const result = store.bulkAssignTax(selectedIds, effectiveBulkTax);
    if (result.ok) {
      const tax = taxFor(effectiveBulkTax);
      setSaved(`${selectedIds.length} ${selectedIds.length === 1 ? "product" : "products"} moved to ${tax?.name ?? "tax group"}.`);
      setSelectedIds([]);
      setBulkError(null);
    } else {
      setBulkError(result.error);
    }
  }

  function openNewProduct() {
    setEditingProduct(null);
    setProductFormOpen(true);
  }

  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setProductFormOpen(true);
  }

  function openNewTax() {
    setEditingTax(null);
    setTaxFormOpen(true);
  }

  function openEditTax(group: TaxGroup) {
    setEditingTax(group);
    setTaxFormOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Catalogue & tax"
        description="What the till sells, how it is priced, and which tax group each line carries. Prices are whole RWF; each sale line rounds up to the next 100 RWF."
        action={
          <div
            className="inline-flex rounded-full border border-line-strong bg-plaster p-1"
            role="group"
            aria-label="Catalogue view"
          >
            {(
              [
                ["products", `Products (${state.products.length})`],
                ["tax", `Tax groups (${state.taxGroups.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={cx(
                  "h-9 rounded-full px-3.5 text-xs font-bold transition-colors sm:text-sm",
                  view === key ? "bg-ink text-plaster" : "text-ink hover:bg-fresh-coat",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        {view === "products" ? (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <div className="relative min-w-[12rem] flex-1">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search products"
                  aria-label="Search products"
                  className={cx(inputClass, "pl-9")}
                />
              </div>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className={cx(inputClass, "w-auto min-w-[9rem]")}
              >
                <option value="all">All categories</option>
                {state.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                className={cx(inputClass, "w-auto min-w-[8.5rem]")}
              >
                <option value="active">Active only</option>
                <option value="archived">Archived only</option>
                <option value="all">All statuses</option>
              </select>
              <Button size="md" className="h-11" onClick={openNewProduct} icon={<Icon name="plus" className="size-4" />}>
                Add product
              </Button>
            </div>

            {selectedIds.length > 0 ? (
              <div className="fade-in mt-3 flex flex-wrap items-center gap-2 rounded-[16px] border border-enamel-green/30 bg-enamel-green/8 px-3.5 py-3">
                <span className="text-sm font-extrabold text-enamel-deep">
                  {selectedIds.length} {selectedIds.length === 1 ? "product" : "products"} selected
                </span>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                  Clear
                </Button>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <label htmlFor="bulk-tax" className="sr-only">
                    Tax group for selected products
                  </label>
                  <select
                    id="bulk-tax"
                    value={effectiveBulkTax}
                    onChange={(event) => setBulkTaxId(event.target.value)}
                    className={cx(inputClass, "h-9 w-auto px-2.5 text-sm")}
                  >
                    {state.taxGroups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name} · {group.rate}%
                      </option>
                    ))}
                  </select>
                  <Button size="sm" onClick={assignTax}>
                    Assign tax
                  </Button>
                </div>
              </div>
            ) : null}
            {bulkError ? (
              <div className="mt-3">
                <Notice tone="brick">{bulkError}</Notice>
              </div>
            ) : null}

            {visibleProducts.length === 0 ? (
              <div className="mt-4 rounded-[18px] border border-dashed border-line-strong bg-plaster/60 px-5 py-8 text-center">
                <p className="font-display text-lg font-bold text-ink">No products match</p>
                <p className="mt-1 text-sm text-muted">
                  Clear the search or switch the status filter. Archived products stay in sales history.
                </p>
              </div>
            ) : (
              <ul className="mt-4 flex flex-col gap-2">
                {visibleProducts.map((product) => {
                  const tax = taxFor(product.taxGroupId);
                  const checked = selectedIds.includes(product.id);
                  return (
                    <li
                      key={product.id}
                      className={cx(
                        "flex flex-wrap items-center gap-3 rounded-[16px] border px-3 py-2.5 transition-colors",
                        checked
                          ? "border-enamel-green/50 bg-enamel-green/8"
                          : "border-line bg-plaster/40 hover:border-line-strong",
                        !product.active && "border-dashed",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(product.id)}
                        aria-label={`Select ${product.name}`}
                        className="size-5 shrink-0 accent-[#0f5c3a]"
                      />
                      <span
                        className={cx(
                          "grid size-10 shrink-0 place-items-center rounded-[12px]",
                          product.active ? "bg-fresh-coat text-enamel-green" : "bg-ink/5 text-muted",
                        )}
                      >
                        <ProductGlyph glyph={product.glyph} className="size-6" />
                      </span>
                      <div className="min-w-0 flex-1 basis-44">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold leading-tight text-ink">
                          {product.name}
                          {!product.active ? <Badge tone="neutral">Archived</Badge> : null}
                        </p>
                        <p className="mt-0.5 text-xs leading-snug text-muted">
                          {categoryName(product.categoryId)} · per {product.unit} · cost {formatRwf(product.cost)} RWF ·
                          low at {product.lowStock}
                        </p>
                      </div>
                      <div className="min-w-[7.5rem] text-right">
                        <p className="tnum font-display text-lg font-extrabold leading-none text-ink">
                          {formatRwf(product.price)} <span className="text-xs font-bold text-muted">RWF</span>
                        </p>
                        <p className="mt-1 text-[11px] font-semibold leading-none text-muted">
                          {tax ? `${tax.name} · ${tax.mode}` : "No tax group"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => openEditProduct(product)}>
                          <Icon name="edit" className="size-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            store.setProductActive(product.id, !product.active);
                            setSaved(
                              product.active
                                ? `${product.name} archived — it leaves the till but stays on past receipts.`
                                : `${product.name} restored to the till.`,
                            );
                          }}
                        >
                          {product.active ? "Archive" : "Restore"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <SavedNote message={saved} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-2xl text-sm leading-snug text-muted">
                Rwanda VAT is 18%. Inclusive means the shelf price already contains the tax; exclusive adds it at
                checkout. Which staples are exempt is sample data until your accountant confirms it — EBM/EIS
                invoicing is a separate system.
              </p>
              <Button size="md" onClick={openNewTax} icon={<Icon name="plus" className="size-4" />}>
                Add tax group
              </Button>
            </div>

            <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {state.taxGroups.map((group) => {
                const count = state.products.filter((product) => product.taxGroupId === group.id).length;
                return (
                  <li key={group.id} className="flex flex-col rounded-[18px] border border-line bg-plaster/45 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-lg font-extrabold leading-tight text-ink">{group.name}</p>
                      <Badge tone={group.rate === 0 ? "neutral" : "green"}>
                        {group.mode === "inclusive" ? "Tax included" : "Added at checkout"}
                      </Badge>
                    </div>
                    <p className="tnum mt-3 font-display text-4xl font-extrabold leading-none tracking-[-0.03em] text-ink">
                      {group.rate}
                      <span className="ml-0.5 text-xl text-muted">%</span>
                    </p>
                    <p className="mt-2 text-xs leading-snug text-muted">
                      On {count} {count === 1 ? "product" : "products"} ·{" "}
                      {group.rate === 0
                        ? "no tax is reported for this group"
                        : `tax is calculated per line after any loyalty discount`}
                      .
                    </p>
                    <div className="mt-auto pt-3">
                      <Button size="sm" variant="secondary" onClick={() => openEditTax(group)}>
                        <Icon name="edit" className="size-3.5" />
                        Edit tax group
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 rounded-[18px] bg-plaster px-4 py-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Bulk assign from Products</p>
              <p className="mt-1 text-sm leading-snug text-muted">
                Switch to Products, tick the items that share a treatment (for example all exempt staples), pick the
                tax group in the green bar and assign once. Receipts keep the tax that was charged at the time of sale.
              </p>
              <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => setView("products")}>
                Go to products
              </Button>
            </div>
            <SavedNote message={saved} />
          </>
        )}
      </OwnerCard>

      {productFormOpen ? (
        <ProductFormSheet
          key={editingProduct?.id ?? "new"}
          product={editingProduct}
          onClose={() => setProductFormOpen(false)}
          onSaved={(message) => {
            setSaved(message);
            setProductFormOpen(false);
          }}
        />
      ) : null}

      {taxFormOpen ? (
        <TaxFormSheet
          key={editingTax?.id ?? "new"}
          group={editingTax}
          onClose={() => setTaxFormOpen(false)}
          onSaved={(message) => {
            setSaved(message);
            setTaxFormOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function ProductFormSheet({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { state, store } = usePos();
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? state.categories[0]?.id ?? "");
  const [unit, setUnit] = useState<Unit>(product?.unit ?? "pc");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [cost, setCost] = useState(product ? String(product.cost) : "");
  const [lowStock, setLowStock] = useState(product ? String(product.lowStock) : "5");
  const [taxGroupId, setTaxGroupId] = useState(product?.taxGroupId ?? state.taxGroups[0]?.id ?? "");
  const [glyph, setGlyph] = useState<GlyphKey>(product?.glyph ?? "bag");
  const [active, setActive] = useState(product?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 7);

  function save() {
    const next: Product = {
      id: product?.id ?? "",
      name,
      categoryId,
      unit,
      price: price.trim() === "" ? 0 : Number(price),
      cost: cost.trim() === "" ? 0 : Number(cost),
      lowStock: lowStock.trim() === "" ? 0 : Number(lowStock),
      taxGroupId,
      glyph,
      active,
    };
    const result = store.saveProduct(next);
    if (result.ok) {
      onSaved(
        product
          ? `${name.trim()} updated — future sales use the new details.`
          : `${name.trim()} added to the till.`,
      );
    } else {
      setError(result.error);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={product ? "Edit product" : "Add a product"}
      subtitle={
        product
          ? "Changes apply to new sales. Past receipts keep the price and tax charged at the time."
          : "New products appear on the till straight away when active."
      }
      wide
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} icon={<Icon name="check" className="size-4" />}>
            {product ? "Save changes" : "Add product"}
          </Button>
        </div>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label="Product name" htmlFor="pf-name" className="sm:col-span-2">
          <input
            id="pf-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            placeholder="e.g. Posho flour 1 kg"
            autoComplete="off"
            className={inputClass}
          />
        </Field>

        <Field label="Category" htmlFor="pf-category">
          <select
            id="pf-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className={inputClass}
          >
            {state.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Tax group" htmlFor="pf-tax">
          <select
            id="pf-tax"
            value={taxGroupId}
            onChange={(event) => setTaxGroupId(event.target.value)}
            className={inputClass}
          >
            {state.taxGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} · {group.rate}% {group.mode}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Unit" htmlFor="pf-unit" hint="kg and L open the quantity pad for fractions.">
          <select
            id="pf-unit"
            value={unit}
            onChange={(event) => setUnit(event.target.value as Unit)}
            className={inputClass}
          >
            {UNITS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Selling price (RWF per unit)" htmlFor="pf-price">
          <input
            id="pf-price"
            value={price}
            inputMode="numeric"
            autoComplete="off"
            onChange={(event) => {
              setPrice(digits(event.target.value));
              setError(null);
            }}
            placeholder="0"
            className={cx(inputClass, "tnum font-display text-lg font-bold")}
          />
        </Field>

        <Field label="Cost price (RWF per unit)" htmlFor="pf-cost" hint="Used for your margin view only.">
          <input
            id="pf-cost"
            value={cost}
            inputMode="numeric"
            autoComplete="off"
            onChange={(event) => {
              setCost(digits(event.target.value));
              setError(null);
            }}
            placeholder="0"
            className={cx(inputClass, "tnum")}
          />
        </Field>

        <Field label="Low-stock alert at (units)" htmlFor="pf-low" hint="Amber badge shows at or below this level.">
          <input
            id="pf-low"
            value={lowStock}
            inputMode="numeric"
            autoComplete="off"
            onChange={(event) => {
              setLowStock(digits(event.target.value).slice(0, 5));
              setError(null);
            }}
            placeholder="5"
            className={cx(inputClass, "tnum")}
          />
        </Field>

        <fieldset className="sm:col-span-2">
          <legend className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Tile glyph</legend>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Product tile glyph">
            {GLYPH_CHOICES.map((choice) => {
              const selected = glyph === choice.key;
              return (
                <button
                  key={choice.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={choice.label}
                  title={choice.label}
                  onClick={() => setGlyph(choice.key)}
                  className={cx(
                    "grid size-12 place-items-center rounded-[14px] border transition-colors",
                    selected
                      ? "border-enamel-green bg-enamel-green text-plaster"
                      : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                  )}
                >
                  <ProductGlyph glyph={choice.key} className="size-6" />
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/60 px-3.5 py-3 sm:col-span-2">
          <div>
            <p className="text-sm font-bold text-ink">Available on the till</p>
            <p className="text-xs leading-snug text-muted">
              Switch off to archive without deleting: it stays on past receipts.
            </p>
          </div>
          <Toggle checked={active} onChange={setActive} label="Available on the till" />
        </div>

        {error ? (
          <div className="sm:col-span-2">
            <Notice tone="brick">{error}</Notice>
          </div>
        ) : null}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          Submit product
        </button>
      </form>
    </Sheet>
  );
}

function TaxFormSheet({
  group,
  onClose,
  onSaved,
}: {
  group: TaxGroup | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { store } = usePos();
  const [name, setName] = useState(group?.name ?? "");
  const [rate, setRate] = useState(group ? String(group.rate) : "");
  const [mode, setMode] = useState<TaxMode>(group?.mode ?? "inclusive");
  const [error, setError] = useState<string | null>(null);

  function save() {
    const result = store.saveTaxGroup({
      id: group?.id ?? "",
      name,
      rate: rate.trim() === "" ? -1 : Number(rate),
      mode,
    });
    if (result.ok) {
      onSaved(`${name.trim()} saved · ${mode === "inclusive" ? "tax included in price" : "tax added at checkout"}.`);
    } else {
      setError(result.error);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={group ? "Edit tax group" : "Add a tax group"}
      subtitle="Products pick their tax group here; changing a group only affects future sales."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} icon={<Icon name="check" className="size-4" />}>
            {group ? "Save tax group" : "Add tax group"}
          </Button>
        </div>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label="Tax group name" htmlFor="tf-name" className="sm:col-span-2">
          <input
            id="tf-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            placeholder="e.g. VAT 18%"
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="Rate (%)" htmlFor="tf-rate" hint="Whole percentage, 0–100.">
          <input
            id="tf-rate"
            value={rate}
            inputMode="numeric"
            autoComplete="off"
            onChange={(event) => {
              setRate(event.target.value.replace(/\D/g, "").slice(0, 3));
              setError(null);
            }}
            placeholder="18"
            className={cx(inputClass, "tnum font-display text-lg font-bold")}
          />
        </Field>
        <Field label="How the rate applies" htmlFor="tf-mode">
          <select
            id="tf-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value as TaxMode)}
            className={inputClass}
          >
            <option value="inclusive">Inclusive — already inside the shelf price</option>
            <option value="exclusive">Exclusive — added at checkout</option>
          </select>
        </Field>
        <div className="rounded-[14px] bg-plaster px-3.5 py-3 text-xs leading-snug text-muted sm:col-span-2">
          Example at this rate: a 1,000 RWF line would report{" "}
          <span className="tnum font-bold text-ink">
            {mode === "inclusive"
              ? `${formatRwf(Math.round((1000 * (Number(rate) || 0)) / (100 + (Number(rate) || 0))))} RWF tax included`
              : `${formatRwf(Math.round((1000 * (Number(rate) || 0)) / 100))} RWF tax added`}
          </span>
          . Confirm your rates and exemptions with your accountant; EBM/EIS is handled separately.
        </div>
        {error ? (
          <div className="sm:col-span-2">
            <Notice tone="brick">{error}</Notice>
          </div>
        ) : null}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          Submit tax group
        </button>
      </form>
    </Sheet>
  );
}
