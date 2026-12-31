"use client";

import { useState } from "react";
import {
  useBulkAssignTax,
  useCategories,
  useCreateCategory,
  useCreateProduct,
  useCreateTaxGroup,
  useDeleteCategory,
  useDeleteProduct,
  useDeleteTaxGroup,
  useProducts,
  useSetProductActive,
  useTaxGroups,
  useUpdateProduct,
} from "@/api/catalogue";
import { apiErrorMessage, isOfflineError } from "@/api/errors";
import type { CategoryDto, ProductDto, TaxGroupDto } from "@/api/schemas";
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
import { resolveProductGlyph } from "@/data/product-icons";
import { formatRwf, isFractionalUnit } from "@/lib/money";
import { UNITS, type TaxMode } from "@/lib/types";
import {
  EmptyPanel,
  HardDeleteAction,
  OwnerCard,
  OwnerQueryBoundary,
  SavedNote,
  type OwnerQueryLike,
} from "./owner-ui";

function formatRate(ratePercent: string | number): string {
  const rate = Number(ratePercent);
  return Number.isFinite(rate) ? String(Number(rate.toFixed(2))) : String(ratePercent);
}

function formatThreshold(value: string | number): string {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(Number(numeric.toFixed(3))) : String(value);
}

function failureMessage(caught: unknown, fallback: string): string {
  return isOfflineError(caught)
    ? "You appear to be offline. Reconnect and try again — nothing was saved."
    : apiErrorMessage(caught, fallback);
}

/** Catalogue & tax: API-backed products, categories, tax groups and bulk assignment. */
export function CatalogueSection() {
  const productsQuery = useProducts();
  const categoriesQuery = useCategories();
  const taxGroupsQuery = useTaxGroups();

  return (
    <OwnerQueryBoundary query={productsQuery} title="Catalogue & tax">
      <CatalogueWorkspace
        products={productsQuery.data ?? []}
        categories={categoriesQuery.data ?? []}
        taxGroups={taxGroupsQuery.data ?? []}
        categoriesQuery={categoriesQuery}
        taxGroupsQuery={taxGroupsQuery}
      />
    </OwnerQueryBoundary>
  );
}

function CatalogueWorkspace({
  products,
  categories,
  taxGroups,
  categoriesQuery,
  taxGroupsQuery,
}: {
  products: ProductDto[];
  categories: CategoryDto[];
  taxGroups: TaxGroupDto[];
  categoriesQuery: OwnerQueryLike;
  taxGroupsQuery: OwnerQueryLike;
}) {
  const setProductActive = useSetProductActive();
  const bulkAssignTax = useBulkAssignTax();

  const [view, setView] = useState<"products" | "tax">("products");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTaxId, setBulkTaxId] = useState(taxGroups.find((group) => group.isDefault)?.id ?? taxGroups[0]?.id ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDto | null>(null);
  const [taxFormOpen, setTaxFormOpen] = useState(false);

  const categoryName = (id: string | null | undefined) =>
    categories.find((category) => category.id === id)?.name ?? "Uncategorised";
  const taxFor = (id: string | null | undefined) => taxGroups.find((group) => group.id === id);
  const defaultTaxId = taxGroups.find((group) => group.isDefault)?.id ?? taxGroups[0]?.id ?? "";
  const effectiveBulkTax = taxGroups.some((group) => group.id === bulkTaxId) ? bulkTaxId : defaultTaxId;
  const effectiveBulkGroup = taxFor(effectiveBulkTax);

  const trimmed = query.trim().toLowerCase();
  const visibleProducts = products.filter((product) => {
    if (statusFilter === "active" && !product.isActive) return false;
    if (statusFilter === "archived" && product.isActive) return false;
    if (categoryFilter !== "all" && product.categoryId !== categoryFilter) return false;
    if (trimmed && !product.name.toLowerCase().includes(trimmed)) return false;
    return true;
  });

  const refsUnavailable =
    (categoriesQuery.data === undefined && categoriesQuery.status !== "loading") ||
    (taxGroupsQuery.data === undefined && taxGroupsQuery.status !== "loading");

  function toggleSelected(productId: string) {
    setBulkError(null);
    setSelectedIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId],
    );
  }

  async function assignTax() {
    if (selectedIds.length === 0) return;
    if (!effectiveBulkTax) {
      setBulkError("Create a tax group first, then assign products to it.");
      return;
    }
    try {
      const updated = await bulkAssignTax.mutateAsync({
        taxGroupId: effectiveBulkTax,
        productIds: selectedIds,
      });
      setSaved(
        `${updated} ${updated === 1 ? "product" : "products"} moved to ${effectiveBulkGroup?.name ?? "tax group"}.`,
      );
      setSelectedIds([]);
      setBulkError(null);
    } catch (caught) {
      setBulkError(failureMessage(caught, "Could not assign the tax group."));
    }
  }

  async function toggleActive(product: ProductDto) {
    try {
      await setProductActive.mutateAsync({ id: product.id, active: !product.isActive });
      setSaved(
        product.isActive
          ? `${product.name} archived — it leaves the till but stays on past receipts.`
          : `${product.name} restored to the till.`,
      );
      setActionError(null);
    } catch (caught) {
      setActionError(failureMessage(caught, "Could not update the product."));
      setSaved(null);
    }
  }

  function openNewProduct() {
    setEditingProduct(null);
    setProductFormOpen(true);
  }

  function openEditProduct(product: ProductDto) {
    setEditingProduct(product);
    setProductFormOpen(true);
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
                ["products", `Products (${products.length})`],
                ["tax", `Tax groups (${taxGroups.length})`],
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
        {refsUnavailable ? (
          <div className="mb-3">
            <Notice tone="amber">
              Categories or tax groups have not loaded on this device yet. Product prices and stock still work; reconnect
              to load the full catalogue.
            </Notice>
          </div>
        ) : null}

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
                {categories.map((category) => (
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
                    disabled={taxGroups.length === 0}
                    className={cx(inputClass, "h-9 w-auto px-2.5 text-sm")}
                  >
                    {taxGroups.length === 0 ? <option value="">No tax groups yet</option> : null}
                    {taxGroups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name} · {formatRate(group.ratePercent)}%
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    disabled={bulkAssignTax.isPending || taxGroups.length === 0}
                    onClick={() => void assignTax()}
                  >
                    {bulkAssignTax.isPending ? "Assigning…" : "Assign tax"}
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
              <div className="mt-4">
                <EmptyPanel
                  title={products.length === 0 ? "No products yet" : "No products match"}
                  body={
                    products.length === 0
                      ? "Add your first product so the till has something to sell."
                      : "Clear the search or switch the status filter. Archived products stay in sales history."
                  }
                  action={
                    products.length === 0 ? (
                      <Button size="sm" onClick={openNewProduct} icon={<Icon name="plus" className="size-4" />}>
                        Add product
                      </Button>
                    ) : undefined
                  }
                />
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
                        !product.isActive && "border-dashed",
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
                          product.isActive ? "bg-fresh-coat text-enamel-green" : "bg-ink/5 text-muted",
                        )}
                      >
                        <ProductGlyph glyph={resolveProductGlyph(null, product.name)} className="size-6" />
                      </span>
                      <div className="min-w-0 flex-1 basis-44">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold leading-tight text-ink">
                          {product.name}
                          {!product.isActive ? <Badge tone="neutral">Archived</Badge> : null}
                        </p>
                        <p className="mt-0.5 text-xs leading-snug text-muted">
                          {categoryName(product.categoryId)} · per {product.unitLabel} · cost{" "}
                          {product.costRwf != null ? `${formatRwf(product.costRwf)} RWF` : "not set"} · low at{" "}
                          {formatThreshold(product.lowStockThreshold)}
                        </p>
                      </div>
                      <div className="min-w-[7.5rem] text-right">
                        <p className="tnum font-display text-lg font-extrabold leading-none text-ink">
                          {formatRwf(product.priceRwf)} <span className="text-xs font-bold text-muted">RWF</span>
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
                          disabled={setProductActive.isPending}
                          onClick={() => void toggleActive(product)}
                        >
                          {product.isActive ? "Archive" : "Restore"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {actionError ? (
              <div className="mt-3">
                <Notice tone="brick">{actionError}</Notice>
              </div>
            ) : null}
            <SavedNote message={saved} />
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <OwnerQueryBoundary query={taxGroupsQuery} title="Tax groups">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="max-w-2xl text-sm leading-snug text-muted">
                    Rwanda VAT is 18%. Inclusive means the shelf price already contains the tax; exclusive adds it at
                    checkout. Tax groups can be added or deleted, and bulk-assigned from the Products view. Past receipts
                    keep the tax charged at the time of sale.
                  </p>
                  <Button size="md" onClick={() => setTaxFormOpen(true)} icon={<Icon name="plus" className="size-4" />}>
                    Add tax group
                  </Button>
                </div>

                {taxGroups.length === 0 ? (
                  <div className="mt-4">
                    <EmptyPanel
                      title="No tax groups yet"
                      body="Add a VAT or exempt group, then assign products to it from the Products view."
                    />
                  </div>
                ) : (
                  <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {taxGroups.map((group) => {
                      const count = products.filter((product) => product.taxGroupId === group.id).length;
                      const rate = Number(group.ratePercent);
                      return (
                        <li
                          key={group.id}
                          className="flex flex-col rounded-[18px] border border-line bg-plaster/45 p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-display text-lg font-extrabold leading-tight text-ink">{group.name}</p>
                            <div className="flex shrink-0 flex-wrap justify-end gap-1">
                              {group.isDefault ? <Badge tone="ink">Default</Badge> : null}
                              <Badge tone={rate === 0 ? "neutral" : "green"}>
                                {group.mode === "inclusive" ? "Tax included" : "Added at checkout"}
                              </Badge>
                            </div>
                          </div>
                          <p className="tnum mt-3 font-display text-4xl font-extrabold leading-none tracking-[-0.03em] text-ink">
                            {formatRate(group.ratePercent)}
                            <span className="ml-0.5 text-xl text-muted">%</span>
                          </p>
                          <p className="mt-2 text-xs leading-snug text-muted">
                            On {count} {count === 1 ? "product" : "products"} ·{" "}
                            {rate === 0
                              ? "no tax is reported for this group"
                              : "tax is calculated per line after any loyalty discount"}
                            .
                          </p>
                          <div className="mt-auto pt-3">
                            <TaxGroupDeleteAction group={group} onSaved={setSaved} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <SavedNote message={saved} />
              </div>
            </OwnerQueryBoundary>

            <OwnerCard title="Categories" description="Categories group products on the till and in reports.">
              <OwnerQueryBoundary query={categoriesQuery} title="Categories">
                <CategoriesManager categories={categories} products={products} onSaved={setSaved} />
              </OwnerQueryBoundary>
            </OwnerCard>

            <div className="rounded-[18px] bg-plaster px-4 py-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Bulk assign from Products</p>
              <p className="mt-1 text-sm leading-snug text-muted">
                Switch to Products, tick the items that share a treatment (for example all exempt staples), pick the tax
                group in the green bar and assign once. Receipts keep the tax that was charged at the time of sale.
              </p>
              <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => setView("products")}>
                Go to products
              </Button>
            </div>
          </div>
        )}
      </OwnerCard>

      {productFormOpen ? (
        <ProductFormSheet
          key={editingProduct?.id ?? "new"}
          product={editingProduct}
          categories={categories}
          taxGroups={taxGroups}
          onClose={() => setProductFormOpen(false)}
          onSaved={(message) => {
            setSaved(message);
            setActionError(null);
            setProductFormOpen(false);
          }}
        />
      ) : null}

      {taxFormOpen ? (
        <TaxFormSheet
          key="new-tax"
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

function TaxGroupDeleteAction({ group, onSaved }: { group: TaxGroupDto; onSaved: (message: string | null) => void }) {
  const deleteTaxGroup = useDeleteTaxGroup();
  return (
    <HardDeleteAction
      description={`Permanently remove ${group.name}? This only works when at most 3 products still use it. Otherwise move those products to another group first.`}
      onConfirm={async () => {
        try {
          await deleteTaxGroup.mutateAsync(group.id);
          onSaved(`${group.name} permanently deleted.`);
        } catch (caught) {
          throw new Error(failureMessage(caught, "Could not delete the tax group."));
        }
      }}
    />
  );
}

function CategoriesManager({
  categories,
  products,
  onSaved,
}: {
  categories: CategoryDto[];
  products: ProductDto[];
  onSaved: (message: string | null) => void;
}) {
  const createCategory = useCreateCategory();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function addCategory() {
    const trimmed = name.trim();
    if (trimmed.length < 1) {
      setError("Enter a category name.");
      return;
    }
    if (trimmed.length > 100) {
      setError("Keep the category name under 100 characters.");
      return;
    }
    try {
      const created = await createCategory.mutateAsync({ name: trimmed });
      setName("");
      setError(null);
      onSaved(`${created.name} category added.`);
    } catch (caught) {
      setError(failureMessage(caught, "Could not add the category."));
      onSaved(null);
    }
  }

  return (
    <div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void addCategory();
        }}
      >
        <div className="min-w-[12rem] flex-1">
          <Field label="New category name" htmlFor="cat-name">
            <input
              id="cat-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder="e.g. Grains & flour"
              autoComplete="off"
              className={inputClass}
            />
          </Field>
        </div>
        <Button
          type="submit"
          className="h-11"
          disabled={createCategory.isPending}
          icon={<Icon name="plus" className="size-4" />}
        >
          {createCategory.isPending ? "Adding…" : "Add category"}
        </Button>
      </form>
      {error ? (
        <div className="mt-3">
          <Notice tone="brick">{error}</Notice>
        </div>
      ) : null}

      {categories.length === 0 ? (
        <div className="mt-3">
          <EmptyPanel
            title="No categories yet"
            body="Add a category above to organise the till and reports. Products can still be saved as uncategorised."
          />
        </div>
      ) : (
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {categories.map((category) => {
            const count = products.filter((product) => product.categoryId === category.id).length;
            return (
              <li
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-line bg-plaster/45 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{category.name}</p>
                  <p className="text-xs text-muted">
                    {count} {count === 1 ? "product" : "products"}
                  </p>
                </div>
                <CategoryDeleteAction category={category} onSaved={onSaved} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CategoryDeleteAction({ category, onSaved }: { category: CategoryDto; onSaved: (message: string | null) => void }) {
  const deleteCategory = useDeleteCategory();
  return (
    <HardDeleteAction
      description={`Permanently remove ${category.name}? This only works when at most 3 products use it. Otherwise move those products first.`}
      onConfirm={async () => {
        try {
          await deleteCategory.mutateAsync(category.id);
          onSaved(`${category.name} permanently deleted.`);
        } catch (caught) {
          throw new Error(failureMessage(caught, "Could not delete the category."));
        }
      }}
    />
  );
}

function ProductFormSheet({
  product,
  categories,
  taxGroups,
  onClose,
  onSaved,
}: {
  product: ProductDto | null;
  categories: CategoryDto[];
  taxGroups: TaxGroupDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? "");
  const [taxGroupId, setTaxGroupId] = useState(
    product?.taxGroupId ?? taxGroups.find((group) => group.isDefault)?.id ?? taxGroups[0]?.id ?? "",
  );
  const [unitLabel, setUnitLabel] = useState(product?.unitLabel ?? "pc");
  const [allowFractional, setAllowFractional] = useState(
    product?.allowFractional ?? isFractionalUnit(product?.unitLabel ?? "pc"),
  );
  const [price, setPrice] = useState(product ? String(product.priceRwf) : "");
  const [cost, setCost] = useState(product?.costRwf != null ? String(product.costRwf) : "");
  const [lowStock, setLowStock] = useState(product ? formatThreshold(product.lowStockThreshold) : "5");
  const [active, setActive] = useState(product?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);

  const unitOptions = UNITS.includes(unitLabel as (typeof UNITS)[number]) ? UNITS : [unitLabel, ...UNITS];
  const busy = createProduct.isPending || updateProduct.isPending;
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 7);
  const decimal = (value: string) => value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 7);

  async function save() {
    const trimmedName = name.trim();
    if (trimmedName.length < 1) {
      setError("Product name is required.");
      return;
    }
    if (trimmedName.length > 160) {
      setError("Keep the product name under 160 characters.");
      return;
    }
    const priceRwf = price.trim() === "" ? 0 : Number(price);
    if (!Number.isInteger(priceRwf) || priceRwf < 0) {
      setError("Selling price must be a whole number of RWF, 0 or more.");
      return;
    }
    const costRwf = cost.trim() === "" ? null : Number(cost);
    if (costRwf !== null && (!Number.isInteger(costRwf) || costRwf < 0)) {
      setError("Cost price must be a whole number of RWF, 0 or more, or left blank.");
      return;
    }
    const lowStockThreshold = lowStock.trim() === "" ? 0 : Number(lowStock);
    if (!Number.isFinite(lowStockThreshold) || lowStockThreshold < 0) {
      setError("Low-stock alert must be 0 or more.");
      return;
    }

    const body = {
      name: trimmedName,
      categoryId: categoryId || null,
      taxGroupId: taxGroupId || null,
      sku: sku.trim() || null,
      unitLabel: unitLabel.trim() || "pc",
      allowFractional,
      priceRwf,
      costRwf,
      lowStockThreshold,
      isActive: active,
    };

    try {
      if (product) {
        await updateProduct.mutateAsync({ id: product.id, body });
        onSaved(`${trimmedName} updated — future sales use the new details.`);
      } else {
        await createProduct.mutateAsync(body);
        onSaved(`${trimmedName} added to the till.`);
      }
    } catch (caught) {
      setError(failureMessage(caught, "Could not save the product."));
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
          <Button
            onClick={() => void save()}
            disabled={busy}
            icon={<Icon name="check" className="size-4" />}
          >
            {busy ? "Saving…" : product ? "Save changes" : "Add product"}
          </Button>
        </div>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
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

        <Field label="Category" htmlFor="pf-category" hint={categories.length === 0 ? "Add categories in the Tax groups view." : undefined}>
          <select
            id="pf-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className={inputClass}
          >
            <option value="">Uncategorised</option>
            {categories.map((category) => (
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
            <option value="">No tax group</option>
            {taxGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} · {formatRate(group.ratePercent)}% {group.mode}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Unit" htmlFor="pf-unit" hint="kg and L open the quantity pad for fractions.">
          <select
            id="pf-unit"
            value={unitLabel}
            onChange={(event) => {
              const next = event.target.value;
              setUnitLabel(next);
              setAllowFractional(isFractionalUnit(next));
              setError(null);
            }}
            className={inputClass}
          >
            {unitOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>

        <Field label="SKU / code" htmlFor="pf-sku" hint="Optional. Shown on the offline workbook and exports.">
          <input
            id="pf-sku"
            value={sku}
            onChange={(event) => {
              setSku(event.target.value);
              setError(null);
            }}
            placeholder="e.g. POSHO-1KG"
            autoComplete="off"
            className={inputClass}
          />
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
            inputMode="decimal"
            autoComplete="off"
            onChange={(event) => {
              setLowStock(decimal(event.target.value).slice(0, 6));
              setError(null);
            }}
            placeholder="5"
            className={cx(inputClass, "tnum")}
          />
        </Field>

        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/60 px-3.5 py-3">
          <div>
            <p className="text-sm font-bold text-ink">Allow fractional quantities</p>
            <p className="text-xs leading-snug text-muted">
              Turns on the decimal quantity pad (used for kg and L).
            </p>
          </div>
          <Toggle checked={allowFractional} onChange={setAllowFractional} label="Allow fractional quantities" />
        </div>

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

        {product ? (
          <div className="rounded-[16px] border border-line bg-plaster/45 p-3.5 sm:col-span-2">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Danger zone</p>
            <p className="mt-1 text-xs leading-snug text-muted">
              Archiving is always safe. Hard delete only works when the product has no stock history and at most 3 sale
              lines.
            </p>
            <div className="mt-2">
              <HardDeleteAction
                description={`Permanently delete ${product.name}? This only works when it has no stock movement history and at most 3 past sale lines. Otherwise archive it instead.`}
                onConfirm={async () => {
                  try {
                    await deleteProduct.mutateAsync(product.id);
                    onSaved(`${product.name} permanently deleted.`);
                    onClose();
                  } catch (caught) {
                    throw new Error(failureMessage(caught, "Could not delete the product."));
                  }
                }}
              />
            </div>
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
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const createTaxGroup = useCreateTaxGroup();
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const [mode, setMode] = useState<TaxMode>("inclusive");
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const trimmedName = name.trim();
    if (trimmedName.length < 1) {
      setError("Tax group name is required.");
      return;
    }
    if (trimmedName.length > 80) {
      setError("Keep the tax group name under 80 characters.");
      return;
    }
    const ratePercent = rate.trim() === "" ? Number.NaN : Number(rate);
    if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100) {
      setError("Enter a rate between 0 and 100.");
      return;
    }
    try {
      const created = await createTaxGroup.mutateAsync({
        name: trimmedName,
        ratePercent,
        mode,
        isDefault,
      });
      onSaved(
        `${created.name} saved · ${mode === "inclusive" ? "tax included in price" : "tax added at checkout"}.`,
      );
    } catch (caught) {
      setError(failureMessage(caught, "Could not create the tax group."));
    }
  }

  const numericRate = Number(rate) || 0;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Add a tax group"
      subtitle="Products pick their tax group in the product form; changing a product's group only affects future sales."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void save()}
            disabled={createTaxGroup.isPending}
            icon={<Icon name="check" className="size-4" />}
          >
            {createTaxGroup.isPending ? "Saving…" : "Add tax group"}
          </Button>
        </div>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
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
        <Field label="Rate (%)" htmlFor="tf-rate" hint="0 to 100, decimals allowed.">
          <input
            id="tf-rate"
            value={rate}
            inputMode="decimal"
            autoComplete="off"
            onChange={(event) => {
              setRate(
                event.target.value
                  .replace(/[^0-9.]/g, "")
                  .replace(/(\..*)\./g, "$1")
                  .slice(0, 6),
              );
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
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/60 px-3.5 py-3 sm:col-span-2">
          <div>
            <p className="text-sm font-bold text-ink">Default tax group</p>
            <p className="text-xs leading-snug text-muted">New products and imported items start with this group.</p>
          </div>
          <Toggle checked={isDefault} onChange={setIsDefault} label="Default tax group" />
        </div>
        <div className="rounded-[14px] bg-plaster px-3.5 py-3 text-xs leading-snug text-muted sm:col-span-2">
          Example at this rate: a 1,000 RWF line would report{" "}
          <span className="tnum font-bold text-ink">
            {mode === "inclusive"
              ? `${formatRwf(Math.round((1000 * numericRate) / (100 + numericRate)))} RWF tax included`
              : `${formatRwf(Math.round((1000 * numericRate) / 100))} RWF tax added`}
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
