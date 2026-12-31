// Pure class-name helpers shared by client AND server components.
// (A "use client" module cannot export functions that a server component calls,
// so the string builders live here and src/components/ui.tsx re-exports them.)

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "amber" | "danger" | "ink";
export type ButtonSize = "sm" | "md" | "lg";

const BUTTON_BASE =
  "inline-flex select-none items-center justify-center whitespace-nowrap font-bold tracking-[-0.005em] transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-45";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-enamel-green text-plaster hover:bg-enamel-deep",
  secondary: "border border-line-strong bg-fresh-coat text-ink hover:border-ink hover:bg-plaster",
  ghost: "text-ink hover:bg-ink/5",
  amber: "bg-amber text-ink hover:bg-[#cf7d16]",
  danger: "border border-brick/35 bg-brick-wash text-brick hover:border-brick",
  ink: "bg-ink text-plaster hover:bg-ink/85",
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 px-3 text-sm",
  md: "h-11 gap-2 px-4 text-[15px]",
  lg: "h-14 gap-2 px-5 text-base",
};

export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cx(BUTTON_BASE, "rounded-full", BUTTON_SIZE[size], BUTTON_VARIANT[variant], className);
}

export const inputClass =
  "h-11 w-full rounded-[10px] border border-line-strong bg-fresh-coat px-3 text-base text-ink placeholder:text-muted/70 transition-colors focus:border-enamel-green focus:outline-none focus-visible:outline-3 focus-visible:outline-enamel-green";

export const labelClass = "block text-xs font-bold uppercase tracking-[0.08em] text-muted";
