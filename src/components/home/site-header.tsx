"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { Icon } from "@/components/icons";
import { buttonClass, cx } from "@/components/ui";
import { navbar } from "@/data/navbar";

function linkClass(
  variant: "link" | "ghost" | "primary",
  block: boolean,
): string {
  if (variant === "primary")
    return buttonClass("primary", "md", block ? "w-full" : undefined);
  if (variant === "ghost") {
    return cx(
      "inline-flex h-11 items-center justify-center rounded-full px-4 text-[15px] font-bold text-ink transition-colors hover:bg-ink/5",
      block && "w-full",
    );
  }
  return cx(
    "inline-flex h-11 items-center rounded-full px-3 text-[15px] font-bold text-ink transition-colors hover:bg-ink/5",
    block && "w-full",
  );
}

function NavLink({
  href,
  external,
  className,
  onClick,
  children,
}: {
  href: string;
  external?: boolean;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  if (external || /^(https?:|mailto:|tel:)/.test(href)) {
    return (
      <a href={href} className={className} onClick={onClick}>
        {children}
      </a>
    );
  }
  // In-page anchors become "/#contact" so the same header works on /partners.
  const target = href.startsWith("#") ? `/${href}` : href;
  return (
    <Link href={target} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

/** Public top bar: brand left, Log In + Get NtangoPOS right, hamburger under sm. */
export function SiteHeader() {
  const [open, setOpen] = useState(false);

  // Close the phone menu when the viewport grows past the phone breakpoint.
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onResize = () => {
      if (window.innerWidth >= 640) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-plaster/90 backdrop-blur supports-[backdrop-filter]:bg-plaster/80 ">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Brand />
        <nav aria-label="Main" className="hidden items-center gap-1.5 sm:flex">
          <NavLink
            href="/partners"
            external={false}
            className={linkClass("link", false)}
          >
            Partner shops
          </NavLink>
          {navbar.links.map((link) => (
            <NavLink
              key={link.id}
              href={link.href}
              external={link.external}
              className={linkClass(link.variant, false)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          aria-expanded={open}
          aria-controls="home-mobile-menu"
          aria-label={open ? "Close menu" : navbar.menuLabel}
          onClick={() => setOpen((value) => !value)}
          className="grid size-11 place-items-center rounded-full border border-line-strong bg-fresh-coat text-ink transition-colors hover:border-ink sm:hidden"
        >
          <Icon name={open ? "close" : "menu"} className="size-5" />
        </button>

        {open ? (
          <div
            id="home-mobile-menu"
            className="fade-in absolute inset-x-0 top-full border-b border-line bg-fresh-coat px-4 pb-4 pt-2 shadow-[0_18px_40px_rgba(20,25,23,0.14)] sm:hidden"
          >
            <nav aria-label="Mobile" className="flex flex-col gap-1.5">
              {navbar.links.map((link) => (
                <NavLink
                  key={link.id}
                  href={link.href}
                  external={link.external}
                  className={linkClass(link.variant, true)}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
              <Link
                href="/partners"
                onClick={() => setOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center rounded-full text-[15px] font-bold text-enamel-700 transition-colors hover:bg-enamel-50"
              >
                Partner shops
              </Link>
            </nav>
          </div>
        ) : null}
      </div>
    </header>
  );
}

/** Skeleton header used by page-level loading states. */
export function SiteHeader_Loading() {
  return (
    <header className="border-b border-line/70 bg-plaster" aria-busy="true">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="skeleton h-9 w-36 rounded-[10px]" />
        <div className="hidden gap-2 sm:flex">
          <div className="skeleton h-11 w-20 rounded-full" />
          <div className="skeleton h-11 w-36 rounded-full" />
        </div>
        <div className="skeleton size-11 rounded-full sm:hidden" />
      </div>
      <span className="sr-only">Loading navigation</span>
    </header>
  );
}

/** Offline header: static links need no network, so it is the real header. */
export function SiteHeader_Offline() {
  return <SiteHeader />;
}
