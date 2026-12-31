"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, isOfflineError } from "@/api/errors";
import { keys } from "@/api/keys";
import type { TenantDto } from "@/api/schemas";
import { useTenant, useUpdateTenantSettings } from "@/api/tenant";
import { Icon } from "@/components/icons";
import { Button, Field, Notice, Toggle, cx, inputClass } from "@/components/ui";
import { loyaltyRuleSentence } from "@/lib/cart";
import { formatRwf } from "@/lib/money";
import type { LoyaltyRule } from "@/lib/types";
import { OwnerCard, OwnerQueryBoundary, SavedNote } from "./owner-ui";

interface ReceiptDraft {
  receiptHeader: string;
  receiptFooter: string;
  receiptLogoUrl: string;
  showTin: boolean;
  showPhone: boolean;
  showAddress: boolean;
  showTaxBreakdown: boolean;
}

function draftFromTenant(tenant: TenantDto): ReceiptDraft {
  return {
    receiptHeader: tenant.receiptHeader ?? "",
    receiptFooter: tenant.receiptFooter ?? "",
    receiptLogoUrl: tenant.receiptLogoUrl ?? "",
    showTin: tenant.receiptVisibility.showTin,
    showPhone: tenant.receiptVisibility.showPhone,
    showAddress: tenant.receiptVisibility.showAddress,
    showTaxBreakdown: tenant.receiptVisibility.showTaxBreakdown,
  };
}

function cleanText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function validateUrl(value: string, label: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return `${label} must start with https://.`;
  try {
    new URL(trimmed);
  } catch {
    return `${label} is not a complete URL. Paste the public link to the image on R2.`;
  }
  return null;
}

function saveFailure(caught: unknown, fallback: string): string {
  return isOfflineError(caught)
    ? "You appear to be offline. Reconnect and try again — nothing was saved."
    : apiErrorMessage(caught, fallback);
}

/** Receipt settings (the thermal slip) and the single optional loyalty rule. */
export function ReceiptSection() {
  const tenantQuery = useTenant();
  return (
    <OwnerQueryBoundary query={tenantQuery} title="Receipt & loyalty">
      {tenantQuery.data ? <ReceiptWorkspace tenant={tenantQuery.data} /> : null}
    </OwnerQueryBoundary>
  );
}

function ReceiptWorkspace({ tenant }: { tenant: TenantDto }) {
  const queryClient = useQueryClient();
  const update = useUpdateTenantSettings();
  const brandingEnabled = tenant.receiptBranding;
  const loyaltyEnabledOnPlan = tenant.loyaltyDiscounts;

  // ---------------------------------------------------------------- receipt slip
  const [receiptDraft, setReceiptDraft] = useState<ReceiptDraft>(() => draftFromTenant(tenant));
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptSaved, setReceiptSaved] = useState<string | null>(null);
  const [savingReceipt, setSavingReceipt] = useState(false);

  const receiptServer = draftFromTenant(tenant);
  const receiptDirty = (Object.keys(receiptServer) as Array<keyof ReceiptDraft>).some(
    (key) => receiptServer[key] !== receiptDraft[key],
  );

  function patchReceipt(partial: Partial<ReceiptDraft>) {
    setReceiptDraft((current) => ({ ...current, ...partial }));
    setReceiptError(null);
    setReceiptSaved(null);
  }

  function seedTenantCaches(updated: TenantDto) {
    queryClient.setQueryData(keys.tenant(), updated);
  }

  async function saveReceipt() {
    if (receiptDraft.receiptFooter.trim().length > 500) {
      setReceiptError("Keep the footer line under 500 characters.");
      setReceiptSaved(null);
      return;
    }
    if (receiptDraft.receiptHeader.trim().length > 500) {
      setReceiptError("Keep the header line under 500 characters.");
      setReceiptSaved(null);
      return;
    }
    const logoProblem = validateUrl(receiptDraft.receiptLogoUrl, "Receipt logo URL");
    if (logoProblem) {
      setReceiptError(logoProblem);
      setReceiptSaved(null);
      return;
    }

    const body: Parameters<typeof update.mutateAsync>[0] = {
      receiptFooter: cleanText(receiptDraft.receiptFooter),
      receiptVisibility: {
        showTin: receiptDraft.showTin,
        showPhone: receiptDraft.showPhone,
        showAddress: receiptDraft.showAddress,
        showTaxBreakdown: receiptDraft.showTaxBreakdown,
      },
    };
    // Header and logo are plan-gated on the API; never send them when the plan lacks branding.
    if (brandingEnabled) {
      body.receiptHeader = cleanText(receiptDraft.receiptHeader);
      body.receiptLogoUrl = cleanText(receiptDraft.receiptLogoUrl);
    }

    setSavingReceipt(true);
    try {
      const updated = await update.mutateAsync(body);
      seedTenantCaches(updated);
      setReceiptDraft(draftFromTenant(updated));
      setReceiptError(null);
      setReceiptSaved("Receipt details saved — the next printed slip uses them.");
    } catch (caught) {
      setReceiptError(saveFailure(caught, "Could not save the receipt settings."));
      setReceiptSaved(null);
    } finally {
      setSavingReceipt(false);
    }
  }

  // ---------------------------------------------------------------- loyalty rule
  const [minMarks, setMinMarks] = useState(String(tenant.loyaltyMinScore));
  const [minBasket, setMinBasket] = useState(String(tenant.loyaltyMinBasketRwf));
  const [ruleType, setRuleType] = useState<LoyaltyRule["type"]>(tenant.loyaltyDiscountType);
  const [ruleValue, setRuleValue] = useState(String(tenant.loyaltyDiscountValue));
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [loyaltySaved, setLoyaltySaved] = useState<string | null>(null);
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  const previewRule: LoyaltyRule = {
    enabled: loyaltyEnabledOnPlan,
    minMarks: Math.max(0, Number(minMarks) || 0),
    minBasket: Math.max(0, Number(minBasket) || 0),
    type: ruleType,
    value: Math.max(0, Number(ruleValue) || 0),
  };

  async function saveLoyaltyRule() {
    const marks = minMarks.trim() === "" ? Number.NaN : Number(minMarks);
    const basket = minBasket.trim() === "" ? Number.NaN : Number(minBasket);
    const value = ruleValue.trim() === "" ? Number.NaN : Number(ruleValue);
    if (!Number.isInteger(marks) || marks < 1) {
      setLoyaltyError("Minimum marks must be a whole number from 1 up.");
      setLoyaltySaved(null);
      return;
    }
    if (!Number.isInteger(basket) || basket < 0) {
      setLoyaltyError("Minimum basket must be a whole number of RWF, 0 or more.");
      setLoyaltySaved(null);
      return;
    }
    if (!Number.isInteger(value) || value < 1) {
      setLoyaltyError(ruleType === "percent" ? "Percent must be a whole number from 1 to 100." : "Amount must be a whole number of RWF, 1 or more.");
      setLoyaltySaved(null);
      return;
    }
    if (ruleType === "percent" && value > 100) {
      setLoyaltyError("Percentage loyalty discount cannot exceed 100%.");
      setLoyaltySaved(null);
      return;
    }

    setSavingLoyalty(true);
    try {
      const updated = await update.mutateAsync({
        loyaltyMinScore: marks,
        loyaltyMinBasketRwf: basket,
        loyaltyDiscountType: ruleType,
        loyaltyDiscountValue: value,
      });
      seedTenantCaches(updated);
      setMinMarks(String(updated.loyaltyMinScore));
      setMinBasket(String(updated.loyaltyMinBasketRwf));
      setRuleType(updated.loyaltyDiscountType);
      setRuleValue(String(updated.loyaltyDiscountValue));
      setLoyaltyError(null);
      setLoyaltySaved("Loyalty rule saved — the till applies it on the next basket.");
    } catch (caught) {
      setLoyaltyError(saveFailure(caught, "Could not save the loyalty rule."));
      setLoyaltySaved(null);
    } finally {
      setSavingLoyalty(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
      <OwnerCard
        title="Receipt settings"
        description="Receipts are plain thermal slips sent to the browser print dialog — no printer driver, no Bluetooth pairing, no fiscal claim. A POS receipt is not an EBM/EIS fiscal invoice."
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveReceipt();
          }}
        >
          <div className="rounded-[16px] border border-line bg-plaster/55 px-3.5 py-3 sm:col-span-2">
            <p className="text-xs leading-snug text-muted">
              Shop name, phone, address and TIN come from your Business profile so they stay the same everywhere.{" "}
              <Link
                href="/owner?tab=profile"
                className="font-bold text-ink underline decoration-line-strong underline-offset-2 hover:text-enamel-green"
              >
                Edit business details
              </Link>
              .
            </p>
          </div>

          <Field
            label="Header line"
            htmlFor="rs-header"
            className="sm:col-span-2"
            hint={
              brandingEnabled
                ? "Short line under the shop name on every slip."
                : "Receipt branding is not included on this plan."
            }
          >
            <input
              id="rs-header"
              value={receiptDraft.receiptHeader}
              disabled={!brandingEnabled}
              onChange={(event) => patchReceipt({ receiptHeader: event.target.value })}
              placeholder={brandingEnabled ? "e.g. Fresh groceries in Kigali" : undefined}
              autoComplete="off"
              className={cx(inputClass, !brandingEnabled && "opacity-55")}
            />
          </Field>

          <Field label="Footer line" htmlFor="rs-footer" className="sm:col-span-2">
            <input
              id="rs-footer"
              value={receiptDraft.receiptFooter}
              onChange={(event) => patchReceipt({ receiptFooter: event.target.value })}
              placeholder="e.g. Murakoze cyane · Thank you for shopping with us"
              autoComplete="off"
              className={inputClass}
            />
          </Field>

          <div className="grid gap-2 rounded-[16px] border border-line bg-plaster/55 p-3.5 sm:col-span-2">
            {(
              [
                ["showTin", "Show TIN on receipts", "Turn off if you would rather not print it on shop slips."],
                ["showPhone", "Show phone on receipts", "Prints the business phone from your profile."],
                ["showAddress", "Show address on receipts", "Prints the business address from your profile."],
                [
                  "showTaxBreakdown",
                  "Show tax breakdown",
                  "Lists VAT included or added per tax group, plus exempt item value.",
                ],
              ] as const
            ).map(([key, label, help]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-ink">{label}</p>
                  <p className="text-xs leading-snug text-muted">{help}</p>
                </div>
                <Toggle
                  checked={receiptDraft[key]}
                  onChange={(next) => patchReceipt({ [key]: next })}
                  label={label}
                />
              </div>
            ))}
          </div>

          <div className="rounded-[16px] border border-line bg-plaster/55 p-3.5 sm:col-span-2">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Receipt logo URL</p>
            {!brandingEnabled ? (
              <p className="mt-1.5 text-xs leading-snug text-amber-ink">
                Receipt branding is not included on this plan. The slip prints clean without a logo.
              </p>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {receiptDraft.receiptLogoUrl.trim() && /^https?:\/\//i.test(receiptDraft.receiptLogoUrl.trim()) ? (
                    <span className="grid h-14 w-24 place-items-center overflow-hidden rounded-[12px] border border-line bg-white p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={receiptDraft.receiptLogoUrl.trim()}
                        alt="Receipt logo preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </span>
                  ) : (
                    <span className="grid h-14 w-24 place-items-center rounded-[12px] border border-dashed border-line-strong text-[11px] font-semibold text-muted">
                      No logo
                    </span>
                  )}
                  <div className="min-w-[12rem] flex-1">
                    <label htmlFor="rs-logo" className="sr-only">
                      Receipt logo URL
                    </label>
                    <input
                      id="rs-logo"
                      value={receiptDraft.receiptLogoUrl}
                      onChange={(event) => patchReceipt({ receiptLogoUrl: event.target.value })}
                      placeholder="https://pub-…r2.dev/tenants/your-shop/receipt-logo.webp"
                      autoComplete="off"
                      spellCheck={false}
                      className={cx(inputClass, "font-mono text-xs")}
                    />
                    <p className="mt-1.5 text-xs leading-snug text-muted">
                      Paste the public R2 link. Leave blank to print without a logo on the slip. Falls back to no logo
                      when empty; the business logo on the app header is set in Business profile.
                    </p>
                  </div>
                  {receiptDraft.receiptLogoUrl.trim() ? (
                    <Button size="sm" variant="secondary" onClick={() => patchReceipt({ receiptLogoUrl: "" })}>
                      Remove logo
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </div>

          {receiptError ? (
            <div className="sm:col-span-2">
              <Notice tone="brick">{receiptError}</Notice>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="submit"
              disabled={!receiptDirty || savingReceipt}
              icon={<Icon name="check" className="size-4" />}
            >
              {savingReceipt ? "Saving…" : "Save receipt settings"}
            </Button>
            {receiptDirty && !savingReceipt ? (
              <button
                type="button"
                onClick={() => {
                  setReceiptDraft(draftFromTenant(tenant));
                  setReceiptError(null);
                  setReceiptSaved(null);
                }}
                className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
              >
                Discard changes
              </button>
            ) : null}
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
              {loyaltyEnabledOnPlan
                ? previewRule.type === "percent"
                  ? `A 5,000 RWF basket would take ${formatRwf(Math.round((5000 * previewRule.value) / 100))} RWF off.`
                  : `A 5,000 RWF basket would take up to ${formatRwf(Math.min(5000, previewRule.value))} RWF off.`
                : "No discount is applied while loyalty discounts are not included on this plan."}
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
              void saveLoyaltyRule();
            }}
          >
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
              <Button type="submit" disabled={savingLoyalty} icon={<Icon name="check" className="size-4" />}>
                {savingLoyalty ? "Saving…" : "Save loyalty rule"}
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
