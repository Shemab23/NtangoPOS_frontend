import Link from "next/link";
import { cx } from "@/lib/ui-classes";

/** The NtangoPOS wordmark + enamel seal, shared by the public chrome and app shell. */
export function Brand({
  href = "/",
  tone = "ink",
  className,
}: {
  href?: string;
  tone?: "ink" | "light";
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="NtangoPOS home"
      className={cx("inline-flex items-center gap-2.5 rounded-full", className)}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid size-9 shrink-0 place-items-center rounded-[10px] font-display text-base font-extrabold leading-none",
          tone === "light" ? "bg-amber text-ink" : "bg-enamel-green text-plaster",
        )}
      >
        N
      </span>
      <span
        className={cx(
          "font-display text-xl font-extrabold leading-none tracking-[-0.03em]",
          tone === "light" ? "text-plaster" : "text-ink",
        )}
      >
        Ntango
        <span className={tone === "light" ? "text-amber-300" : "text-enamel-green"}>POS</span>
      </span>
    </Link>
  );
}
