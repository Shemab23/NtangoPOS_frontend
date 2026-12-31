"use client";

import { useState, type ReactNode } from "react";
import type { ApiError } from "@/api/errors";
import { apiErrorMessage } from "@/api/errors";
import type { ApiQueryStatus } from "@/api/query";
import { Icon } from "@/components/icons";
import { Button, Notice, cx } from "@/components/ui";

/** Quiet panel used across the owner desk: fresh coat sheet on plaster. */
export function OwnerCard({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cx(
        "rounded-[22px] border border-line bg-fresh-coat p-4 sm:rounded-[24px] sm:p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
            {title}
          </h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm leading-snug text-muted">{description}</p>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Small inline status line that disappears after the next action. */
export function SavedNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className="fade-in mt-3 inline-flex items-center gap-2 rounded-full bg-enamel-green/10 px-3 py-1.5 text-xs font-bold text-enamel-deep"
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-enamel-green" />
      {message}
    </p>
  );
}

/** Two-tone usage chip, e.g. "2 of 3 branches used". */
export function UsageChip({ label, used, limit }: { label: string; used: number; limit: number }) {
  const atLimit = used >= limit;
  return (
    <span
      className={cx(
        "tnum inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold",
        atLimit ? "bg-amber-wash text-amber-ink" : "bg-plaster text-ink",
      )}
    >
      {label}: {used} of {limit} used
    </span>
  );
}

/** Simple label + value row. */
export function DataRow({
  label,
  children,
  mono = false,
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line py-2 text-sm last:border-b-0">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={cx("min-w-0 break-words text-right font-bold text-ink", mono && "font-mono text-xs leading-relaxed")}>
        {children}
      </dd>
    </div>
  );
}

/** The shape every API hook result shares, trimmed to what a section needs. */
export interface OwnerQueryLike {
  status: ApiQueryStatus;
  data: unknown;
  error: ApiError | null;
  refetch: () => void;
}

/**
 * Renders the right variant for an API query: loading skeleton, offline /
 * error notice with a retry button, or the real content (with a quiet offline
 * banner when the data came from the on-device cache).
 */
export function OwnerQueryBoundary({
  query,
  title,
  children,
}: {
  query: OwnerQueryLike;
  title: string;
  children: ReactNode;
}) {
  if (query.data === undefined) {
    if (query.status === "error" || query.status === "offline") {
      const offline = query.status === "offline";
      return (
        <OwnerCard title={title}>
          <Notice tone={offline ? "amber" : "brick"}>
            {offline
              ? "You appear to be offline and this section has not been saved on this device yet."
              : apiErrorMessage(query.error, "We could not load this section.")}
          </Notice>
          <div className="mt-3">
            <Button
              size="sm"
              variant="secondary"
              onClick={query.refetch}
              icon={<Icon name="refresh" className="size-4" />}
            >
              Try again
            </Button>
          </div>
        </OwnerCard>
      );
    }
    return (
      <OwnerCard title={title}>
        <div aria-busy="true" aria-live="polite" className="space-y-3">
          <div className="skeleton h-4 w-48 rounded-full" />
          <div className="skeleton h-20 w-full rounded-[16px]" />
          <div className="skeleton h-20 w-full rounded-[16px]" />
          <span className="sr-only">Loading {title}…</span>
        </div>
      </OwnerCard>
    );
  }
  return (
    <>
      {query.status === "offline" ? (
        <Notice tone="amber">
          Showing the last copy saved on this device. Reconnect to make changes.
        </Notice>
      ) : null}
      {children}
    </>
  );
}

/** Empty state panel shared by the owner sections. */
export function EmptyPanel({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-dashed border-line-strong bg-plaster/60 px-5 py-8 text-center">
      <p className="font-display text-lg font-bold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-snug text-muted">{body}</p>
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  );
}

/**
 * Guarded hard delete: a small inline confirmation that asks the API to erase
 * the record. The backend only allows it when no protected history is attached
 * and at most 3 linked rows are affected; any block reason is shown verbatim.
 */
export function HardDeleteAction({
  label = "Delete forever",
  description,
  onConfirm,
  disabled = false,
  className,
}: {
  label?: string;
  description: string;
  onConfirm: () => Promise<void>;
  disabled?: boolean;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      setConfirming(false);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not delete this record."));
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          setConfirming(true);
          setError(null);
        }}
        className={cx("text-brick hover:bg-brick-wash", className)}
        icon={<Icon name="trash" className="size-3.5" />}
      >
        {label}…
      </Button>
    );
  }

  return (
    <div className="w-full rounded-[14px] border border-brick/30 bg-brick-wash p-3">
      <p className="text-xs font-semibold leading-snug text-brick">{description}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => void run()}
          icon={<Icon name="trash" className="size-3.5" />}
        >
          {busy ? "Deleting…" : "Yes, delete forever"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
      {error ? (
        <div className="mt-2.5">
          <Notice tone="brick">{error}</Notice>
        </div>
      ) : null}
    </div>
  );
}
