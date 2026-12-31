"use client";

import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon } from "./icons";
import { buttonClass, cx, inputClass, labelClass, type ButtonSize, type ButtonVariant } from "@/lib/ui-classes";

export { buttonClass, cx, inputClass, labelClass };
export type { ButtonSize, ButtonVariant };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  icon,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, cx(fullWidth && "w-full", className))}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export type BadgeTone = "green" | "amber" | "neutral" | "ink" | "brick";

const BADGE_TONE: Record<BadgeTone, string> = {
  green: "bg-enamel-green/10 text-enamel-deep",
  amber: "bg-amber-wash text-amber-ink",
  neutral: "bg-ink/5 text-ink",
  ink: "bg-ink text-plaster",
  brick: "bg-brick-wash text-brick",
};

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold leading-none",
        BADGE_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs leading-snug text-muted">{hint}</p> : null}
      {error ? (
        <p className="text-xs font-bold leading-snug text-brick" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  describedBy,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  describedBy?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-45",
        checked ? "border-enamel-green bg-enamel-green" : "border-line-strong bg-ink/10",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-fresh-coat shadow-[0_1px_2px_rgba(20,25,23,0.25)] transition-all",
          checked ? "left-[23px]" : "left-[3px]",
        )}
      />
    </button>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={onClose}
        className="fade-in absolute inset-0 cursor-default bg-ink/50"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "sheet-in relative flex max-h-[92dvh] w-full flex-col rounded-t-[24px] border border-line bg-fresh-coat shadow-[0_24px_60px_rgba(20,25,23,0.25)] sm:max-h-[86dvh] sm:rounded-[24px]",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-5">
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold leading-tight text-ink">{title}</h2>
            {subtitle ? <p className="mt-1 text-sm leading-snug text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5"
          >
            <Icon name="close" className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer ? (
          <footer className="border-t border-line bg-plaster/60 px-5 py-4">{footer}</footer>
        ) : null}
      </div>
    </div>
  );
}

/** Small inline notice: used for errors (brick) and locked-feature explanations (amber). */
export function Notice({
  tone = "amber",
  children,
  className,
}: {
  tone?: "amber" | "brick" | "green";
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    amber: "border-amber/50 bg-amber-wash text-amber-ink",
    brick: "border-brick/30 bg-brick-wash text-brick",
    green: "border-enamel-green/25 bg-enamel-green/10 text-enamel-deep",
  } as const;
  return (
    <div
      className={cx(
        "rounded-[12px] border px-3.5 py-3 text-sm font-semibold leading-snug",
        tones[tone],
        className,
      )}
    >
      {children}
    </div>
  );
}
