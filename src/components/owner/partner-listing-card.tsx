"use client";

// "Partner directory listing" — the shop's two public switches, saved to the
// real backend (PATCH /api/tenant/settings):
//   1. Show this shop on /partners (isPartner)
//   2. Let customers start an order on WhatsApp (acceptsOnlineOrders)
// When the card is rendered outside the app's query provider (unit tests, bare
// SSR) it falls back to the offline variant instead of throwing.

import Link from "next/link";
import { useContext, useState } from "react";
import { QueryClientContext, useQueryClient } from "@tanstack/react-query";
import { keys } from "@/api/keys";
import { useTenant, useUpdateTenantSettings } from "@/api/tenant";
import { apiErrorMessage, isOfflineError } from "@/api/errors";
import { Icon } from "@/components/icons";
import { Button, Notice, Toggle, cx } from "@/components/ui";
import { useConnection } from "@/state/connection";

interface ListingDraft {
  isPartner: boolean;
  acceptsOnlineOrders: boolean;
}

function sameDraft(a: ListingDraft, b: ListingDraft): boolean {
  return a.isPartner === b.isPartner && a.acceptsOnlineOrders === b.acceptsOnlineOrders;
}

/** Actual card: shows the live switches and saves them to the backend. */
export function PartnerListingCardLive() {
  const queryClient = useQueryClient();
  const connection = useConnection();
  const tenant = useTenant(true);
  const update = useUpdateTenantSettings();

  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const server: ListingDraft = {
    isPartner: tenant.data?.isPartner ?? false,
    acceptsOnlineOrders: tenant.data?.acceptsOnlineOrders ?? false,
  };
  const current = draft ?? server;
  const dirty = !sameDraft(current, server);
  const offline = tenant.status === "offline" || connection.phase === "offline";
  const slug = tenant.data?.slug ?? "";

  function patch(partial: Partial<ListingDraft>) {
    setSaved(null);
    setError(null);
    const next = { ...current, ...partial };
    // Online orders only make sense for a listed shop.
    if (!next.isPartner) next.acceptsOnlineOrders = false;
    setDraft(sameDraft(next, server) ? null : next);
  }

  async function handleSave() {
    if (!draft || !dirty) return;
    setSaved(null);
    setError(null);
    try {
      const next: ListingDraft = {
        isPartner: draft.isPartner,
        acceptsOnlineOrders: draft.isPartner ? draft.acceptsOnlineOrders : false,
      };
      const updated = await update.mutateAsync(next);
      // The response is already validated by the API layer; seed the cache so
      // the switches don't flicker back while the refetch runs.
      queryClient.setQueryData(keys.tenant(), updated);
      setDraft(null);
      setSaved(
        next.isPartner
          ? next.acceptsOnlineOrders
            ? "Saved. Your shop is listed and customers can start orders on WhatsApp."
            : "Saved. Your shop is listed; customers can see prices and stock but cannot order online."
          : "Saved. Your shop is no longer listed in the public partner directory.",
      );
    } catch (caught) {
      setError(
        isOfflineError(caught)
          ? "You appear to be offline. Reconnect and try again — nothing was saved."
          : apiErrorMessage(caught, "We could not save your listing. Try again."),
      );
    }
  }

  if (tenant.status === "loading") {
    return <PartnerListingCard_Loading />;
  }

  if (tenant.status === "error") {
    return (
      <section
        aria-labelledby="partner-listing-error-title"
        className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6"
      >
        <h2 id="partner-listing-error-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
          Partner directory listing
        </h2>
        <Notice tone="brick" className="mt-3">
          {tenant.error?.status === 403
            ? "Only the shop owner can change whether the shop is listed publicly."
            : apiErrorMessage(tenant.error, "We could not load your listing settings.")}
        </Notice>
        <div className="mt-3">
          <Button type="button" variant="secondary" size="sm" onClick={() => void tenant.refetch()} icon={<Icon name="refresh" className="size-4" />}>
            Try again
          </Button>
        </div>
      </section>
    );
  }

  if (offline && !tenant.data) {
    return <PartnerListingCard_Offline />;
  }

  return (
    <section aria-labelledby="partner-listing-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-enamel-100 text-enamel-800">
            <Icon name="tag" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="partner-listing-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
              Partner directory listing
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Put your shop on the public partner page so customers can see your prices and stock by branch, and
              choose whether they can start an order on WhatsApp. Only active branches and active products are shown.
            </p>
          </div>
        </div>
        {slug ? (
          <Link
            href={`/partners/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="hidden shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-fresh-coat px-3.5 py-2 text-xs font-extrabold text-ink transition-colors hover:border-ink sm:inline-flex"
          >
            View public page
            <Icon name="arrow-right" className="size-3.5" />
          </Link>
        ) : null}
      </div>

      {offline ? (
        <p className="mt-4 flex items-start gap-2 rounded-[12px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-snug text-amber-800" role="status">
          <Icon name="wifi-off" className="mt-0.5 size-3.5 shrink-0" />
          <span>You are offline. These are the last saved settings; changing them needs a connection.</span>
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div
          className={cx(
            "flex items-start justify-between gap-4 rounded-[16px] border px-4 py-3.5 transition-colors",
            current.isPartner ? "border-enamel-100 bg-enamel-50/70" : "border-line bg-plaster/60",
          )}
        >
          <div className="min-w-0">
            <p id="partner-listing-show-label" className="text-sm font-extrabold text-ink">
              Show my shop on the partner directory
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Your shop, branch locations, active products, prices in RWF and stock per branch become visible to anyone
              at <span className="font-semibold text-ink/80">/partners</span>.
            </p>
          </div>
          <Toggle
            checked={current.isPartner}
            onChange={(next) => patch({ isPartner: next })}
            label="Show my shop on the partner directory"
            describedBy="partner-listing-show-label"
            disabled={offline || update.isPending}
          />
        </div>

        <div
          className={cx(
            "flex items-start justify-between gap-4 rounded-[16px] border px-4 py-3.5 transition-colors",
            !current.isPartner
              ? "border-line bg-plaster/40 opacity-60"
              : current.acceptsOnlineOrders
                ? "border-enamel-100 bg-enamel-50/70"
                : "border-line bg-plaster/60",
          )}
        >
          <div className="min-w-0">
            <p id="partner-listing-orders-label" className="text-sm font-extrabold text-ink">
              Accept online orders via WhatsApp
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Adds an &ldquo;Order on WhatsApp&rdquo; button to your public page and to every product that is in stock.
              Off means customers can browse but not order — the page says you are not taking online orders yet.
            </p>
          </div>
          <Toggle
            checked={current.acceptsOnlineOrders}
            onChange={(next) => patch({ acceptsOnlineOrders: next })}
            label="Accept online orders via WhatsApp"
            describedBy="partner-listing-orders-label"
            disabled={offline || !current.isPartner || update.isPending}
          />
        </div>
      </div>

      {error ? (
        <Notice tone={offline ? "amber" : "brick"} className="mt-3">
          {error}
        </Notice>
      ) : null}
      {saved && !error ? (
        <Notice tone="green" className="mt-3">
          <span className="inline-flex items-start gap-1.5">
            <Icon name="check" className="mt-0.5 size-4 shrink-0" />
            {saved}
          </span>
        </Notice>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={!dirty || offline || update.isPending}
          icon={<Icon name="check" className="size-4" />}
        >
          {update.isPending ? "Saving…" : "Save listing"}
        </Button>
        {dirty && !update.isPending ? (
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setError(null);
            }}
            className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
          >
            Discard changes
          </button>
        ) : null}
        {slug ? (
          <Link
            href={`/partners/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900 sm:hidden"
          >
            View public page
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/** Safe entry point: needs the query provider; falls back to the offline note otherwise. */
export function PartnerListingCard() {
  const client = useContext(QueryClientContext);
  if (!client) return <PartnerListingCard_Offline />;
  return <PartnerListingCardLive />;
}

export function PartnerListingCard_Loading() {
  return (
    <section aria-busy="true" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <div className="skeleton size-11 shrink-0 rounded-[13px]" />
        <div className="flex-1">
          <div className="skeleton h-6 w-64 max-w-full rounded-full" />
          <div className="mt-2.5 skeleton h-3.5 w-full rounded-full" />
          <div className="mt-1.5 skeleton h-3.5 w-2/3 rounded-full" />
        </div>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="skeleton h-24 rounded-[16px]" />
        <div className="skeleton h-24 rounded-[16px]" />
      </div>
      <span className="sr-only">Partner directory listing</span>
    </section>
  );
}

/** Offline (or no query provider): explains where the switches live. */
export function PartnerListingCard_Offline() {
  return (
    <section aria-labelledby="partner-listing-offline-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-amber-wash text-amber-ink">
          <Icon name="wifi-off" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="partner-listing-offline-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
            Partner directory listing
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Changing whether your shop appears on the public partner page needs a live connection to your shop
            account. Reconnect to load your listing settings.
          </p>
        </div>
      </div>
    </section>
  );
}
