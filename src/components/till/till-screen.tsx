"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, ProductGlyph } from "@/components/icons";
import { StatusBar } from "@/components/status-bar";
import { Button, Sheet, cx } from "@/components/ui";
import { computeCartTotals } from "@/lib/cart";
import { formatQty, formatRwf, isFractionalUnit } from "@/lib/money";
import { customerForPricing } from "@/lib/sales";
import { isLowStock, stockLevelsForBranch } from "@/lib/stock";
import type { CartLine, Product } from "@/lib/types";
import { usePos } from "@/state/pos-store";
import { CartPanel } from "./cart-panel";
import { CashSheet } from "./cash-sheet";
import { ChannelPicker } from "./channel-sheet";
import { QuantityPad, type PadTarget } from "./quantity-pad";

/** Till — the default screen. Products and category tabs left, live cart right (or in a bottom sheet on phones). */
export function TillScreen() {
  const router = useRouter();
  const { state, store } = usePos();

  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [padTarget, setPadTarget] = useState<PadTarget | null>(null);
  const [cashOpen, setCashOpen] = useState(false);
  const [ussdOpen, setUssdOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const activeProducts = state.products.filter((product) => product.active);
  const activeBranch = state.branches.find((branch) => branch.id === state.activeBranchId) ?? state.branches[0];
  const cashier = state.staff.find((member) => member.id === state.cashierId);
  const stock = stockLevelsForBranch(state.stockMovements, state.activeBranchId);
  const totals = computeCartTotals(state.cart, {
    loyalty: state.loyalty,
    customer: customerForPricing(state.customers, state.cartCustomer),
  });

  const trimmedQuery = query.trim().toLowerCase();
  const filtered = activeProducts.filter((product) => {
    if (categoryId !== "all" && product.categoryId !== categoryId) return false;
    if (trimmedQuery && !product.name.toLowerCase().includes(trimmedQuery)) return false;
    return true;
  });

  const categoryTabs = [
    { id: "all", name: "All", count: activeProducts.length },
    ...state.categories
      .map((category) => ({
        id: category.id,
        name: category.name,
        count: activeProducts.filter((product) => product.categoryId === category.id).length,
      }))
      .filter((category) => category.count > 0),
  ];

  function pickProduct(product: Product) {
    if (isFractionalUnit(product.unit)) {
      const existing = state.cart.find((line) => line.productId === product.id);
      setPadTarget({
        mode: "add",
        productId: product.id,
        name: product.name,
        unit: product.unit,
        unitPrice: product.price,
        glyph: product.glyph,
        initialQtyMilli: 500,
        inCartQtyMilli: existing?.qtyMilli ?? 0,
      });
      return;
    }
    store.addToCart(product.id, 1000);
  }

  function editLine(line: CartLine) {
    setPadTarget({
      mode: "edit",
      productId: line.productId,
      name: line.name,
      unit: line.unit,
      unitPrice: line.unitPrice,
      glyph: line.glyph,
      initialQtyMilli: line.qtyMilli,
      inCartQtyMilli: line.qtyMilli,
    });
  }

  function openCash() {
    setMobileCartOpen(false);
    setCashOpen(true);
  }

  function openUssd() {
    setMobileCartOpen(false);
    setUssdOpen(true);
  }

  return (
    <>
      <StatusBar />

      <main id="main">
        <h1 className="sr-only">Till · {activeBranch?.name ?? "Branch"}</h1>

        <div className="mx-auto max-w-[1480px] px-3 pb-28 pt-3 sm:px-4 lg:grid lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_392px] lg:gap-3 lg:overflow-hidden lg:pb-3 xl:grid-cols-[minmax(0,1fr)_420px]">
          <section aria-label="Products" className="flex min-h-0 flex-col lg:overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 px-1 pb-2">
              <p className="text-sm font-bold text-ink">
                <span className="sm:hidden">
                  {activeBranch?.name} · {cashier?.name ?? "Cashier"}
                </span>
                <span className="hidden sm:inline">Serving at {activeBranch?.name}</span>
              </p>
              <p className="text-xs font-semibold text-muted">Each line rounds up to 100 RWF</p>
            </div>

            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                role="searchbox"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search rice, oil, soap…"
                aria-label="Search products by name"
                autoComplete="off"
                enterKeyHint="search"
                spellCheck={false}
                className="h-13 w-full rounded-[14px] border border-line-strong bg-fresh-coat pl-12 pr-12 text-base font-semibold text-ink placeholder:font-normal placeholder:text-muted/80 transition-colors focus:border-enamel-green focus:outline-none focus-visible:outline-3 focus-visible:outline-enamel-green"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:bg-plaster hover:text-ink"
                >
                  <Icon name="close" className="size-4" />
                </button>
              ) : null}
            </div>

            <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Product categories">
              {categoryTabs.map((tab) => {
                const active = tab.id === categoryId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategoryId(tab.id)}
                    className={cx(
                      "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors",
                      active
                        ? "border-ink bg-ink text-plaster"
                        : "border-line-strong bg-fresh-coat text-ink hover:border-ink",
                    )}
                  >
                    {tab.name}
                    <span className={cx("tnum text-[11px] font-bold", active ? "text-plaster/60" : "text-muted")}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 min-h-0 flex-1 pb-4 lg:overflow-y-auto lg:pr-1">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center rounded-[18px] border border-dashed border-line-strong bg-fresh-coat/60 px-5 py-10 text-center">
                  <span className="grid size-12 place-items-center rounded-full bg-plaster text-muted">
                    <Icon name="search" className="size-5" />
                  </span>
                  <p className="mt-3 font-display text-lg font-bold text-ink">
                    {trimmedQuery ? `No product matches “${query.trim()}”` : "Nothing in this category yet"}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {trimmedQuery ? "Check the spelling or try another category." : "Switch back to all products or add items in the owner area."}
                  </p>
                  <Button
                    variant="secondary"
                    size="md"
                    className="mt-3"
                    onClick={() => {
                      setQuery("");
                      setCategoryId("all");
                    }}
                  >
                    Show all products
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
                  {filtered.map((product) => {
                    const level = stock[product.id] ?? 0;
                    const low = isLowStock(level, product);
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => pickProduct(product)}
                        aria-label={`${product.name}, ${formatRwf(product.price)} RWF per ${product.unit}${low ? `, low stock, ${formatQty(level)} ${product.unit} left` : ""}. Tap to add.`}
                        className="group flex min-h-[158px] flex-col rounded-[18px] border border-line bg-fresh-coat p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_6px_0_rgba(20,25,23,0.10)] active:translate-y-0 active:shadow-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-plaster text-enamel-green transition-colors group-hover:bg-enamel-green group-hover:text-plaster">
                            <ProductGlyph glyph={product.glyph} className="size-7" />
                          </span>
                          {low ? (
                            <span className="rounded-full bg-amber px-2.5 py-1 text-[11px] font-extrabold leading-none text-ink">
                              {level <= 0 ? "Out" : `Low · ${formatQty(level)} ${product.unit}`}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-3 line-clamp-2 font-display text-[15px] font-bold leading-tight text-ink sm:text-base">
                          {product.name}
                        </p>
                        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                          <div>
                            <p className="tnum font-display text-[22px] font-extrabold leading-none tracking-[-0.02em] text-ink sm:text-2xl">
                              {formatRwf(product.price)}{" "}
                              <span className="text-xs font-bold tracking-normal text-muted">RWF</span>
                            </p>
                            <p className="mt-1 text-xs font-semibold text-muted">per {product.unit}</p>
                          </div>
                          <span
                            aria-hidden="true"
                            className="grid size-9 shrink-0 place-items-center rounded-full border border-line-strong text-ink transition-colors group-hover:border-enamel-green group-hover:bg-enamel-green group-hover:text-plaster"
                          >
                            <Icon name="plus" className="size-4" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <aside className="hidden min-h-0 lg:flex" aria-label="Current sale">
            <CartPanel variant="panel" onCash={openCash} onUssd={openUssd} onEditLine={editLine} />
          </aside>
        </div>

        {/* Phone / small tablet cart bar */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-fresh-coat px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4 lg:hidden">
          <div className="mx-auto flex max-w-[1480px] items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileCartOpen(true)}
              className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full border border-line-strong bg-fresh-coat px-3 text-left transition-colors hover:border-ink"
            >
              <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-enamel-green text-plaster">
                <Icon name="tray" className="size-4" />
                {totals.itemCount > 0 ? (
                  <span className="tnum absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-amber text-[10px] font-extrabold text-ink">
                    {totals.itemCount}
                  </span>
                ) : null}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  Cart · {totals.itemCount} {totals.itemCount === 1 ? "line" : "lines"}
                </span>
                <span className="tnum block truncate font-display text-lg font-extrabold leading-tight text-ink">
                  {formatRwf(totals.total)} RWF
                </span>
              </span>
            </button>
            <Button
              size="lg"
              className="h-14 shrink-0 px-5"
              disabled={totals.itemCount === 0}
              onClick={() => setMobileCartOpen(true)}
            >
              Checkout
            </Button>
          </div>
        </div>
      </main>

      <Sheet
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title="Cart"
        subtitle={`${activeBranch?.name ?? "Branch"} · ${cashier?.name ?? "Cashier"}`}
      >
        <CartPanel variant="sheet" onCash={openCash} onUssd={openUssd} onEditLine={editLine} />
      </Sheet>

      {padTarget ? (
        <QuantityPad
          target={padTarget}
          onClose={() => setPadTarget(null)}
          onApply={(qtyMilli) => {
            if (padTarget.mode === "add") store.addToCart(padTarget.productId, qtyMilli);
            else store.setCartQty(padTarget.productId, qtyMilli);
          }}
          onRemove={padTarget.mode === "edit" ? () => store.removeCartLine(padTarget.productId) : undefined}
        />
      ) : null}

      {cashOpen ? (
        <CashSheet
          total={totals.total}
          itemCount={totals.itemCount}
          customerName={state.cartCustomer}
          loyaltyLabel={totals.loyaltyLabel}
          branchName={activeBranch?.name ?? "Branch"}
          onClose={() => setCashOpen(false)}
          onDone={(saleId) => {
            setCashOpen(false);
            router.push(`/receipt/${saleId}`);
          }}
        />
      ) : null}

      {ussdOpen ? (
        <ChannelPicker
          total={totals.total}
          itemCount={totals.itemCount}
          onClose={() => setUssdOpen(false)}
          onCreated={(intentId) => {
            setUssdOpen(false);
            router.push(`/pay/${intentId}`);
          }}
        />
      ) : null}
    </>
  );
}
