"use client";

// Small connection indicator that lives in the app shell and on the login page.
// online -> green dot; reconnecting -> amber + "retry n of 3"; offline -> amber
// with a "Try again" action that probes the backend and refetches failed queries.

import { useConnection } from "@/state/connection";
import { Icon } from "@/components/icons";
import { cx } from "@/components/ui";

export function ConnectionPill({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const connection = useConnection();
  const phase = connection.phase;
  const busy = phase === "reconnecting";

  const tone =
    phase === "online"
      ? "border-enamel-green/25 bg-enamel-50 text-enamel-800"
      : phase === "offline"
        ? "border-amber/60 bg-amber-wash text-amber-ink"
        : "border-amber/50 bg-amber-50 text-amber-800";

  const icon = phase === "online" ? "wifi" : phase === "offline" ? "wifi-off" : "refresh";
  const label = phase === "online" ? "Online" : phase === "offline" ? "Offline" : connection.label;

  if (phase === "online") {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold",
          tone,
          className,
        )}
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-enamel-green" />
        {label}
      </span>
    );
  }

  return (
    <button
      type="button"
      role="status"
      aria-live="polite"
      onClick={() => void connection.retry()}
      title={phase === "offline" ? "You are offline. Tap to try again." : "Reconnecting. Tap to try now."}
      className={cx(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold transition-colors hover:border-ink",
        tone,
        className,
      )}
    >
      <Icon name={icon} className={cx("size-3.5 shrink-0", busy && "animate-spin")} />
      <span className={compact ? "max-w-[9.5rem] truncate" : undefined}>
        {phase === "offline" ? "Offline · Try again" : label}
      </span>
    </button>
  );
}

/** Skeleton variant for the first paint. */
export function ConnectionPill_Loading() {
  return (
    <span aria-busy="true" className="inline-flex h-9 w-24 items-center justify-center rounded-full border border-line bg-fresh-coat">
      <span className="skeleton h-3 w-14 rounded-full" />
      <span className="sr-only">Checking connection</span>
    </span>
  );
}

/** Static offline pill (used by offline-only previews and tests). */
export function ConnectionPill_Offline() {
  return (
    <span
      role="status"
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber/60 bg-amber-wash px-3 text-xs font-extrabold text-amber-ink"
    >
      <Icon name="wifi-off" className="size-3.5 shrink-0" />
      Offline
    </span>
  );
}
