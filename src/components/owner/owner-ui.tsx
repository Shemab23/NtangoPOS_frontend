"use client";

import type { ReactNode } from "react";
import { cx } from "@/components/ui";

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
