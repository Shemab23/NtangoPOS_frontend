"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage, isOfflineError } from "@/api/errors";
import { keys } from "@/api/keys";
import { TENANT_KINDS, type TenantDto, type TenantKind } from "@/api/schemas";
import { useTenant, useUpdateTenantSettings } from "@/api/tenant";
import { Icon } from "@/components/icons";
import { Badge, Button, Field, Notice, cx, inputClass } from "@/components/ui";
import { loginKinds } from "@/data/login";
import { OwnerCard, OwnerQueryBoundary, SavedNote } from "./owner-ui";

interface ProfileDraft {
  name: string;
  kind: TenantKind;
  logoUrl: string;
  businessPhone: string;
  businessAddress: string;
  businessTin: string;
}

function draftFromTenant(tenant: TenantDto): ProfileDraft {
  return {
    name: tenant.name,
    kind: tenant.kind ?? "other",
    logoUrl: tenant.logoUrl ?? "",
    businessPhone: tenant.businessPhone ?? "",
    businessAddress: tenant.businessAddress ?? "",
    businessTin: tenant.businessTin ?? "",
  };
}

function cleanText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function validateLogoUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) return "Keep the logo URL under 500 characters.";
  if (!/^https?:\/\//i.test(trimmed)) return "The logo URL must start with https:// (for example your R2 public link).";
  try {
    new URL(trimmed);
  } catch {
    return "That does not look like a complete URL. Paste the full public link to the image on R2.";
  }
  return null;
}

function LogoPreview({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const trimmed = url.trim();
  const usable = /^https?:\/\//i.test(trimmed);

  if (!usable) {
    return (
      <span className="grid size-16 shrink-0 place-items-center rounded-[16px] border border-dashed border-line-strong bg-plaster/60 text-center text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
        No logo
      </span>
    );
  }
  if (failed) {
    return (
      <span className="grid size-16 shrink-0 place-items-center rounded-[16px] border border-brick/30 bg-brick-wash text-center text-[10px] font-bold uppercase tracking-[0.08em] text-brick">
        Not found
      </span>
    );
  }
  return (
    <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-[16px] border border-line bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={trimmed}
        alt={`${name || "Business"} logo preview`}
        onError={() => setFailed(true)}
        className="size-full object-cover"
      />
    </span>
  );
}

/** Business profile: the shop identity, kind and R2 logo reused across the app. */
export function ProfileSection() {
  const tenantQuery = useTenant();
  return (
    <OwnerQueryBoundary query={tenantQuery} title="Business profile">
      {tenantQuery.data ? <ProfileForm tenant={tenantQuery.data} /> : null}
    </OwnerQueryBoundary>
  );
}

function ProfileForm({ tenant }: { tenant: TenantDto }) {
  const queryClient = useQueryClient();
  const update = useUpdateTenantSettings();
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromTenant(tenant));
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const server = draftFromTenant(tenant);
  const dirty = (Object.keys(server) as Array<keyof ProfileDraft>).some((key) => server[key] !== draft[key]);

  function patch(partial: Partial<ProfileDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
    setError(null);
    setSaved(null);
  }

  async function save() {
    const name = draft.name.trim();
    if (name.length < 2) {
      setError("Business name must be at least 2 characters.");
      setSaved(null);
      return;
    }
    if (draft.businessPhone.trim().length > 40) {
      setError("Keep the phone number under 40 characters.");
      setSaved(null);
      return;
    }
    if (draft.businessAddress.trim().length > 300) {
      setError("Keep the address under 300 characters.");
      setSaved(null);
      return;
    }
    if (draft.businessTin.trim().length > 40) {
      setError("Keep the TIN under 40 characters.");
      setSaved(null);
      return;
    }
    const logoProblem = validateLogoUrl(draft.logoUrl);
    if (logoProblem) {
      setError(logoProblem);
      setSaved(null);
      return;
    }

    try {
      const updated = await update.mutateAsync({
        name,
        kind: draft.kind,
        logoUrl: cleanText(draft.logoUrl),
        businessPhone: cleanText(draft.businessPhone),
        businessAddress: cleanText(draft.businessAddress),
        businessTin: cleanText(draft.businessTin),
      });
      // Seed both caches so the shell identity and profile reflect the change immediately.
      queryClient.setQueryData(keys.tenant(), updated);
      queryClient.setQueryData(keys.flags(), {
        status: updated.status,
        planName: updated.planName,
        maxBranches: updated.maxBranches,
        maxUsers: updated.maxUsers,
        historyDays: updated.historyDays,
        receiptBranding: updated.receiptBranding,
        loyaltyDiscounts: updated.loyaltyDiscounts,
        advancedExports: updated.advancedExports,
      });
      setDraft(draftFromTenant(updated));
      setError(null);
      setSaved("Business profile saved — the new name and logo show across the app.");
    } catch (caught) {
      setError(
        isOfflineError(caught)
          ? "You appear to be offline. Reconnect and try again — nothing was saved."
          : apiErrorMessage(caught, "Could not save the business profile."),
      );
      setSaved(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Business profile"
        description="Your shop name, kind, logo and contact details. This identity is reused on the sign-in picker, partner directory, receipts and the app header."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="amber">{tenant.planName}</Badge>
            <Badge tone={tenant.status === "active" ? "green" : "neutral"}>{tenant.status}</Badge>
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
          <div className="flex flex-wrap items-center gap-4 rounded-[18px] border border-line bg-plaster/55 p-3.5 sm:col-span-2">
            <LogoPreview key={draft.logoUrl.trim()} url={draft.logoUrl} name={draft.name} />
            <div className="min-w-[14rem] flex-1">
              <Field
                label="Logo URL (stored on R2)"
                htmlFor="bp-logo"
                hint="Paste the public https:// link of the image already uploaded to your R2 bucket. Square images look best."
              >
                <input
                  id="bp-logo"
                  value={draft.logoUrl}
                  onChange={(event) => patch({ logoUrl: event.target.value })}
                  placeholder="https://pub-…r2.dev/tenants/your-shop/logo.webp"
                  autoComplete="off"
                  spellCheck={false}
                  className={cx(inputClass, "font-mono text-xs")}
                />
              </Field>
            </div>
            {draft.logoUrl.trim() ? (
              <Button size="sm" variant="secondary" onClick={() => patch({ logoUrl: "" })}>
                Clear logo
              </Button>
            ) : null}
          </div>

          <Field label="Business name" htmlFor="bp-name">
            <input
              id="bp-name"
              value={draft.name}
              onChange={(event) => patch({ name: event.target.value })}
              autoComplete="organization"
              className={cx(inputClass, "font-display font-bold")}
            />
          </Field>
          <Field label="Shop kind" htmlFor="bp-kind" hint="Shown to customers in the partner directory and on the sign-in picker.">
            <select
              id="bp-kind"
              value={draft.kind}
              onChange={(event) => patch({ kind: event.target.value as TenantKind })}
              className={inputClass}
            >
              {TENANT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {loginKinds[kind] ?? kind}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Business phone" htmlFor="bp-phone" hint="Printed on receipts when phone visibility is on.">
            <input
              id="bp-phone"
              value={draft.businessPhone}
              onChange={(event) => patch({ businessPhone: event.target.value })}
              placeholder="e.g. 0788 123 456"
              autoComplete="tel"
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="TIN" htmlFor="bp-tin" hint="Printed on receipts when the TIN toggle is on.">
            <input
              id="bp-tin"
              value={draft.businessTin}
              onChange={(event) => patch({ businessTin: event.target.value })}
              placeholder="e.g. 102345678"
              autoComplete="off"
              className={cx(inputClass, "tnum")}
            />
          </Field>
          <Field label="Business address" htmlFor="bp-address" className="sm:col-span-2">
            <input
              id="bp-address"
              value={draft.businessAddress}
              onChange={(event) => patch({ businessAddress: event.target.value })}
              placeholder="e.g. KK 15 Ave, Gikondo, Kigali"
              autoComplete="street-address"
              className={inputClass}
            />
          </Field>

          {error ? (
            <div className="sm:col-span-2">
              <Notice tone="brick">{error}</Notice>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="submit"
              disabled={!dirty || update.isPending}
              icon={<Icon name="check" className="size-4" />}
            >
              {update.isPending ? "Saving…" : "Save profile"}
            </Button>
            {dirty && !update.isPending ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(draftFromTenant(tenant));
                  setError(null);
                  setSaved(null);
                }}
                className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
              >
                Discard changes
              </button>
            ) : null}
            <SavedNote message={saved} />
          </div>
        </form>
      </OwnerCard>

      <OwnerCard title="Shop identity" description="How this business is identified by NtangoPOS.">
        <dl className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-[16px] border border-line bg-plaster/45 px-3.5 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Shop code</dt>
            <dd className="mt-1 break-all font-mono text-sm font-bold text-ink">{tenant.slug}</dd>
            <p className="mt-1 text-xs leading-snug text-muted">Used in the public partner link.</p>
          </div>
          <div className="rounded-[16px] border border-line bg-plaster/45 px-3.5 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Kind</dt>
            <dd className="mt-1 text-sm font-bold text-ink">{loginKinds[draft.kind] ?? draft.kind}</dd>
            <p className="mt-1 text-xs leading-snug text-muted">Filters customers use on /partners.</p>
          </div>
          <div className="rounded-[16px] border border-line bg-plaster/45 px-3.5 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Plan</dt>
            <dd className="mt-1 text-sm font-bold text-ink">
              {tenant.planName} · {tenant.maxBranches} branches · {tenant.maxUsers} seats
            </dd>
            <p className="mt-1 text-xs leading-snug text-muted">Plan changes are handled by the NtangoPOS team.</p>
          </div>
        </dl>
      </OwnerCard>
    </div>
  );
}
