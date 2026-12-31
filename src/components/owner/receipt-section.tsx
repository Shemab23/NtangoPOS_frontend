"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { Icon } from "@/components/icons";
import { Button, Field, Notice, Toggle, buttonClass, cx, inputClass } from "@/components/ui";
import { loyaltyRuleSentence } from "@/lib/cart";
import { formatRwf } from "@/lib/money";
import type { LoyaltyRule, ReceiptSettings } from "@/lib/types";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";

const MAX_LOGO_BYTES = 400 * 1024;

/** Receipt settings (the thermal slip) and the single optional loyalty rule. */
export function ReceiptSection() {
  const { state, store } = usePos();
  const brandingEnabled = state.tenant.flags.receiptBranding;
  const loyaltyEnabledOnPlan = state.tenant.flags.loyaltyDiscounts;

  const [receiptDraft, setReceiptDraft] = useState<ReceiptSettings>(state.receiptSettings);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [receiptSaved, setReceiptSaved] = useState<string | null>(null);

  const [ruleEnabled, setRuleEnabled] = useState(state.loyalty.enabled);
  const [minMarks, setMinMarks] = useState(String(state.loyalty.minMarks));
  const [minBasket, setMinBasket] = useState(String(state.loyalty.minBasket));
  const [ruleType, setRuleType] = useState<LoyaltyRule["type"]>(state.loyalty.type);
  const [ruleValue, setRuleValue] = useState(String(state.loyalty.value));
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [loyaltySaved, setLoyaltySaved] = useState<string | null>(null);

  const latestSale = [...state.sales].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];

  const previewRule: LoyaltyRule = {
    enabled: ruleEnabled && loyaltyEnabledOnPlan,
    minMarks: Math.max(0, Number(minMarks) || 0),
    minBasket: Math.max(0, Number(minBasket) || 0),
    type: ruleType,
    value: Math.max(0, Number(ruleValue) || 0),
  };

  function patchReceipt(partial: Partial<ReceiptSettings>) {
    setReceiptDraft((current) => ({ ...current, ...partial }));
    setReceiptError(null);
    setReceiptSaved(null);
  }

  function handleLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!brandingEnabled) {
      setLogoError("Receipt branding is not included on this plan. Ask for a manual plan change.");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setLogoError("Pick an image file (PNG, JPG or WebP).");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Pick an image under 400 KB so receipts and backups stay light.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        patchReceipt({ logoDataUrl: reader.result });
        setLogoError(null);
      }
    };
    reader.onerror = () => setLogoError("Could not read that image. Try another file.");
    reader.readAsDataURL(file);
  }

  function saveReceipt() {
    const result = store.saveReceiptSettings(receiptDraft);
    if (result.ok) {
      setReceiptDraft(store.getState().receiptSettings);
      setReceiptError(null);
      setReceiptSaved("Receipt details saved — the next printed slip uses them.");
    } else {
      setReceiptError(result.error);
      setReceiptSaved(null);
    }
  }

  function saveLoyaltyRule() {
    const rule: LoyaltyRule = {
      enabled: ruleEnabled && loyaltyEnabledOnPlan,
      minMarks: minMarks.trim() === "" ? -1 : Number(minMarks),
      minBasket: minBasket.trim() === "" ? -1 : Number(minBasket),
      type: ruleType,
      value: ruleValue.trim() === "" ? -1 : Number(ruleValue),
    };
    const result = store.saveLoyalty(rule);
    if (result.ok) {
      const next = store.getState().loyalty;
      setRuleEnabled(next.enabled);
      setMinMarks(String(next.minMarks));
      setMinBasket(String(next.minBasket));
      setRuleType(next.type);
      setRuleValue(String(next.value));
      setLoyaltyError(null);
      setLoyaltySaved("Loyalty rule saved — the till applies it on the next basket.");
    } else {
      setLoyaltyError(result.error);
      setLoyaltySaved(null);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
      <OwnerCard
        title="Receipt settings"
        description="Receipts are plain thermal slips sent to the browser print dialog — no printer driver, no Bluetooth pairing, no fiscal claim. A POS receipt is not an EBM/EIS fiscal invoice."
        action={
          latestSale ? (
            <Link href={`/receipt/${latestSale.id}`} className={buttonClass("secondary", "sm")}>
              <Icon name="receipt" className="size-4" />
              Preview latest receipt
            </Link>
          ) : undefined
        }
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveReceipt();
          }}
        >
          <Field label="Shop name" htmlFor="rs-shop" className="sm:col-span-2">
            <input
              id="rs-shop"
              value={receiptDraft.shopName}
              onChange={(event) => patchReceipt({ shopName: event.target.value })}
              autoComplete="off"
              className={cx(inputClass, "font-display font-bold")}
            />
          </Field>
          <Field label="Header line" htmlFor="rs-header" className="sm:col-span-2" hint="Short line under the shop name.">
            <input
              id="rs-header"
              value={receiptDraft.headerLine}
              onChange={(event) => patchReceipt({ headerLine: event.target.value })}
              autoComplete="off"
              className={inputClass}
            />
          </Field>
          <Field label="Phone" htmlFor="rs-phone">
            <input
              id="rs-phone"
              value={receiptDraft.phone}
              onChange={(event) => patchReceipt({ phone: event.target.value })}
              autoComplete="off"
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="TIN" htmlFor="rs-tin" hint="Shown only when the TIN toggle is on.">
            <input
              id="rs-tin"
              value={receiptDraft.tin}
              onChange={(event) => patchReceipt({ tin: event.target.value })}
              autoComplete="off"
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Address" htmlFor="rs-address" className="sm:col-span-2">
            <input
              id="rs-address"
              value={receiptDraft.address}
              onChange={(event) => patchReceipt({ address: event.target.value })}
              autoComplete="off"
              className={inputClass}
            />
          </Field>
          <Field label="Footer line" htmlFor="rs-footer" className="sm:col-span-2">
            <input
              id="rs-footer"
              value={receiptDraft.footerLine}
              onChange={(event) => patchReceipt({ footerLine: event.target.value })}
              autoComplete="off"
              className={inputClass}
            />
          </Field>

          <div className="grid gap-2 rounded-[16px] border border-line bg-plaster/55 p-3.5 sm:col-span-2">
            {(
              [
                ["showTin", "Show TIN on receipts", "Turn off if you would rather not print it on shop slips."],
                ["showTax", "Show tax breakdown", "Lists VAT included or added per tax group, plus exempt item value."],
                ["showCashier", "Show cashier name", "Prints who served the customer on each slip."],
              ] as const
            ).map(([key, label, help]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-ink">{label}</p>
                  <p className="text-xs leading-snug text-muted">{help}</p>
                </div>
                <Toggle
                  checked={receiptDraft[key]}
                  onChange={(next) =>
                    patchReceipt(
                      key === "showTin" ? { showTin: next } : key === "showTax" ? { showTax: next } : { showCashier: next },
                    )
                  }
                  label={label}
                />
              </div>
            ))}
          </div>

          <div className="rounded-[16px] border border-line bg-plaster/55 p-3.5 sm:col-span-2">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Receipt logo</p>
            {!brandingEnabled ? (
              <p className="mt-1.5 text-xs leading-snug text-amber-ink">
                Receipt branding is not included on this plan. The slip prints clean without a logo.
              </p>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {receiptDraft.logoDataUrl ? (
                    <span className="grid h-14 w-24 place-items-center overflow-hidden rounded-[12px] border border-line bg-white p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={receiptDraft.logoDataUrl} alt="Receipt logo preview" className="max-h-full max-w-full object-contain" />
                    </span>
                  ) : (
                    <span className="grid h-14 w-24 place-items-center rounded-[12px] border border-dashed border-line-strong text-[11px] font-semibold text-muted">
                      No logo
                    </span>
                  )}
                  <div className="min-w-[12rem] flex-1">
                    <label htmlFor="rs-logo" className="sr-only">
                      Upload receipt logo
                    </label>
                    <input
                      id="rs-logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogo}
                      className="block w-full cursor-pointer rounded-[10px] border border-line-strong bg-fresh-coat text-sm text-muted file:mr-3 file:h-10 file:cursor-pointer file:rounded-full file:border-0 file:bg-ink file:px-4 file:text-sm file:font-bold file:text-plaster hover:file:bg-ink/85"
                    />
                    <p className="mt-1.5 text-xs leading-snug text-muted">
                      PNG, JPG or WebP under 400 KB. Stored on this device with the receipt settings.
                    </p>
                  </div>
                  {receiptDraft.logoDataUrl ? (
                    <Button size="sm" variant="secondary" onClick={() => patchReceipt({ logoDataUrl: null })}>
                      Remove logo
                    </Button>
                  ) : null}
                </div>
                {logoError ? (
                  <div className="mt-2">
                    <Notice tone="brick">{logoError}</Notice>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {receiptError ? (
            <div className="sm:col-span-2">
              <Notice tone="brick">{receiptError}</Notice>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" icon={<Icon name="check" className="size-4" />}>
              Save receipt settings
            </Button>
            <SavedNote message={receiptSaved} />
          </div>
        </form>
      </OwnerCard>

      <div className="flex flex-col gap-4">
        <OwnerCard
          title="Loyalty rule"
          description="Marks are a simple score: every confirmed sale adds +1 mark to one named customer. This is the only discount rule in the shop."
        >
          <div className="rounded-[18px] bg-ink px-4 py-4 text-plaster">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/60">What the till will do</p>
            <p className="mt-1.5 font-display text-lg font-bold leading-snug">{loyaltyRuleSentence(previewRule)}</p>
            <p className="mt-2 text-xs leading-snug text-plaster/70">
              {ruleEnabled && loyaltyEnabledOnPlan
                ? previewRule.type === "percent"
                  ? `A 5,000 RWF basket would take ${formatRwf(Math.round((5000 * previewRule.value) / 100))} RWF off.`
                  : `A 5,000 RWF basket would take up to ${formatRwf(Math.min(5000, previewRule.value))} RWF off.`
                : "No discount is applied while the rule is off."}
            </p>
          </div>

          {!loyaltyEnabledOnPlan ? (
            <div className="mt-3">
              <Notice tone="amber">
                Loyalty discounts are not included on this plan. Marks still add up; discounts stay off until the plan is
                changed by hand.
              </Notice>
            </div>
          ) : null}

          <form
            className="mt-3 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              saveLoyaltyRule();
            }}
          >
            <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-plaster/60 px-3.5 py-3">
              <div>
                <p className="text-sm font-bold text-ink">Apply the discount</p>
                <p className="text-xs leading-snug text-muted">
                  {loyaltyEnabledOnPlan
                    ? "Switch off to keep collecting marks without giving a discount."
                    : "Unavailable on this plan."}
                </p>
              </div>
              <Toggle
                checked={ruleEnabled && loyaltyEnabledOnPlan}
                onChange={(next) => {
                  setRuleEnabled(next);
                  setLoyaltySaved(null);
                  setLoyaltyError(null);
                }}
                label="Apply the loyalty discount"
                disabled={!loyaltyEnabledOnPlan}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Minimum marks" htmlFor="loy-marks">
                <input
                  id="loy-marks"
                  value={minMarks}
                  inputMode="numeric"
                  autoComplete="off"
                  onChange={(event) => {
                    setMinMarks(event.target.value.replace(/\D/g, "").slice(0, 4));
                    setLoyaltyError(null);
                    setLoyaltySaved(null);
                  }}
                  className={cx(inputClass, "tnum")}
                />
              </Field>
              <Field label="Minimum basket (RWF)" htmlFor="loy-basket">
                <input
                  id="loy-basket"
                  value={minBasket}
                  inputMode="numeric"
                  autoComplete="off"
                  onChange={(event) => {
                    setMinBasket(event.target.value.replace(/\D/g, "").slice(0, 9));
                    setLoyaltyError(null);
                    setLoyaltySaved(null);
                  }}
                  className={cx(inputClass, "tnum")}
                />
              </Field>
              <Field label="Discount type" htmlFor="loy-type">
                <select
                  id="loy-type"
                  value={ruleType}
                  onChange={(event) => {
                    setRuleType(event.target.value as LoyaltyRule["type"]);
                    setLoyaltyError(null);
                    setLoyaltySaved(null);
                  }}
                  className={inputClass}
                >
                  <option value="percent">Percent off</option>
                  <option value="fixed">Fixed RWF off</option>
                </select>
              </Field>
              <Field
                label={ruleType === "percent" ? "Percent (1–100)" : "Amount (RWF)"}
                htmlFor="loy-value"
              >
                <input
                  id="loy-value"
                  value={ruleValue}
                  inputMode="numeric"
                  autoComplete="off"
                  onChange={(event) => {
                    setRuleValue(event.target.value.replace(/\D/g, "").slice(0, 7));
                    setLoyaltyError(null);
                    setLoyaltySaved(null);
                  }}
                  className={cx(inputClass, "tnum")}
                />
              </Field>
            </div>

            {loyaltyError ? <Notice tone="brick">{loyaltyError}</Notice> : null}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" icon={<Icon name="check" className="size-4" />}>
                Save loyalty rule
              </Button>
              <SavedNote message={loyaltySaved} />
            </div>
          </form>
        </OwnerCard>

        <div className="rounded-[22px] border border-dashed border-line-strong bg-plaster/60 px-4 py-3.5 text-xs leading-relaxed text-muted">
          <p className="font-bold text-ink">How marks are earned</p>
          <p className="mt-1">
            Cash sale: the cashier attaches a customer name in the cart before completing. USSD-QR: the payer&apos;s name
            typed at confirmation is the customer. A new name creates a customer; an existing name (matched without
            caring about capitals) gets the mark. Cancelled QRs never earn marks.
          </p>
        </div>
      </div>
    </div>
  );
}
