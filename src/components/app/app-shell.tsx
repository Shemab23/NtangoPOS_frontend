"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearApiCache } from "@/api/cache";
import { useTenant } from "@/api/tenant";
import { Brand } from "@/components/brand";
import { Icon } from "@/components/icons";
import { cx } from "@/components/ui";
import {
  ConnectionPill,
  ConnectionPill_Offline,
} from "@/components/app/connection-pill";
import { navGroupsForRole, ROLE_LABELS, type NavItem } from "@/data/navigation";
import { useSession } from "@/state/session";

function isItemActive(
  item: NavItem,
  pathname: string,
  ownerTab: string,
): boolean {
  if (item.tab) {
    return pathname.startsWith("/owner") && item.tab === ownerTab;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Reads ?tab= for the owner desk inside a Suspense boundary so pages stay static-friendly. */
function OwnerTabProbe({ onTab }: { onTab: (tab: string) => void }) {
  const params = useSearchParams();
  const tab = params?.get("tab");
  const pathname = usePathname() ?? "";
  useEffect(() => {
    if (pathname.startsWith("/owner")) onTab(tab ?? "profile");
  }, [tab, pathname, onTab]);
  return null;
}

function NavLinks({
  items,
  active,
  variant,
  onNavigate,
}: {
  items: readonly NavItem[];
  active: (item: NavItem) => boolean;
  variant: "sidebar" | "top" | "drawer";
  onNavigate?: () => void;
}) {
  return (
    <>
      {items.map((item) => {
        const isActive = active(item);
        const base =
          variant === "sidebar"
            ? "flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-sm font-bold transition-colors"
            : variant === "top"
              ? "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-bold transition-colors"
              : "flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left text-[15px] font-bold transition-colors";
        return (
          <Link
            key={item.id}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cx(
              base,
              isActive
                ? "bg-enamel-green text-plaster"
                : variant === "top"
                  ? "text-ink/80 hover:bg-enamel-50 hover:text-ink"
                  : "text-ink/80 hover:bg-enamel-50 hover:text-ink",
            )}
          >
            <Icon
              name={item.icon}
              className={cx(
                "size-[18px] shrink-0",
                isActive ? "text-amber-200" : "text-muted",
              )}
            />
            <span className="min-w-0 flex-1 truncate">
              {variant === "top" ? item.shortLabel : item.label}
            </span>
          </Link>
        );
      })}
    </>
  );
}

function ShellPill({
  offlinePreview,
  compact,
}: {
  offlinePreview?: boolean;
  compact?: boolean;
}) {
  if (offlinePreview) return <ConnectionPill_Offline />;
  return <ConnectionPill compact={compact} />;
}

function ShellSkeleton({
  label = "Checking your session",
}: {
  label?: string;
}) {
  return (
    <div
      className="min-h-dvh bg-plaster lg:grid lg:grid-cols-[272px_minmax(0,1fr)]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <aside className="hidden border-r border-line bg-fresh-coat p-4 lg:flex lg:flex-col lg:gap-3">
        <div className="skeleton h-9 w-36 rounded-[10px]" />
        <div className="mt-6 skeleton h-3 w-20 rounded-full" />
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="skeleton h-10 w-full rounded-[12px]" />
        ))}
        <div className="mt-auto skeleton h-10 w-full rounded-full" />
      </aside>
      <div className="flex min-h-dvh flex-col">
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <div className="skeleton h-9 w-32 rounded-[10px] lg:hidden" />
          <div className="skeleton hidden h-6 w-40 rounded-full lg:block" />
          <div className="skeleton h-9 w-24 rounded-full" />
        </div>
        <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          <div className="skeleton h-10 w-56 rounded-[12px]" />
          <div className="skeleton mt-3 h-4 w-80 rounded-full" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="skeleton h-28 rounded-[20px]" />
            ))}
          </div>
          <div className="mt-4 skeleton h-56 rounded-[20px]" />
        </div>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function initialsFor(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "N";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function AppShellInner({
  children,
  offlinePreview = false,
}: {
  children: ReactNode;
  offlinePreview?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ownerTab, setOwnerTab] = useState("profile");
  const handleOwnerTab = useCallback((tab: string) => setOwnerTab(tab), []);
  const role = session.role;
  const tenantQuery = useTenant(role === "owner");
  const tenant = tenantQuery.data ?? null;

  function isTillGracePath(pathname: string): boolean {
    return (
      pathname === "/till" ||
      pathname.startsWith("/pay/") ||
      pathname.startsWith("/receipt/")
    );
  }
  // Close the phone drawer whenever the route changes (external navigation state).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawerOpen(false);
  }, [pathname]);

  // Escape closes the drawer.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  const tillGrace =
    session.status !== "authenticated" &&
    session.offlineTillSession !== null &&
    isTillGracePath(pathname);
  const effectiveRole = role ?? session.offlineTillSession?.claims.role ?? null;
  const mustChangePassword = session.claims?.mustChangePassword === true;
  const blockedForRole =
    effectiveRole !== null &&
    effectiveRole !== "owner" &&
    pathname.startsWith("/owner");

  useEffect(() => {
    if (!session.hydrated) return;
    if ((session.status !== "authenticated" && !tillGrace) || !effectiveRole) {
      const search =
        typeof window !== "undefined" ? window.location.search : "";
      const next = `${pathname}${search}`;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (session.claims?.mustChangePassword) {
      router.replace("/login");
      return;
    }
    if (effectiveRole !== "owner" && pathname.startsWith("/owner")) {
      router.replace("/dashboard?denied=owner");
    }
  }, [
    session.hydrated,
    session.status,
    session.claims,
    tillGrace,
    effectiveRole,
    pathname,
    router,
  ]);

  if (
    !session.hydrated ||
    session.status !== "authenticated" ||
    !role ||
    mustChangePassword ||
    blockedForRole
  ) {
    return <ShellSkeleton />;
  }

  const groups = navGroupsForRole(role);
  const activeItem = groups
    .flatMap((group) => group.items)
    .find((item) => isItemActive(item, pathname, ownerTab));
  const pageLabel = activeItem?.label ?? "NtangoPOS";
  const roleLabel = ROLE_LABELS[role];
  const userName = session.user?.name ?? "Signed in";
  const shopName = tenant?.name ?? session.user?.tenantName ?? null;
  const logoUrl = tenant?.logoUrl ?? session.user?.tenantLogoUrl ?? null;
  const isOwner = role === "owner";
  const profileHref = "/owner?tab=profile";

  function handleSignOut() {
    session.signOut();
    clearApiCache();
    queryClient.clear();
    router.replace("/login");
  }

  const logoTile = (size: "sm" | "md") =>
    logoUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={shopName ? `${shopName} logo` : "Business logo"}
        className={cx(
          "shrink-0 rounded-[11px] border border-line bg-fresh-coat object-cover",
          size === "sm" ? "size-9" : "size-10",
        )}
      />
    ) : (
      <span
        aria-hidden="true"
        className={cx(
          "grid shrink-0 place-items-center rounded-[11px] bg-enamel-100 font-display font-extrabold text-enamel-800",
          size === "sm" ? "size-9 text-xs" : "size-10 text-sm",
        )}
      >
        {initialsFor(shopName ?? userName)}
      </span>
    );

  /** Owner identity chip in the top bar: name + logo + role. Opens business profile. */
  const identityChip = (compact = false) => {
    const inner = (
      <>
        {logoTile(compact ? "sm" : "md")}
        <span className="min-w-0 text-left leading-tight">
          <span className="block max-w-[11rem] truncate text-sm font-extrabold text-ink">
            {userName}
          </span>
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-enamel-700">
            {roleLabel}
            {shopName ? (
              <span className="font-bold normal-case tracking-normal text-muted">
                {" "}
                · {shopName}
              </span>
            ) : null}
          </span>
        </span>
        {isOwner ? (
          <Icon name="chevron-down" className="hidden size-4 shrink-0 text-muted sm:block" />
        ) : null}
      </>
    );
    const base =
      "flex items-center gap-2.5 rounded-full border border-line bg-fresh-coat py-1.5 pl-1.5 pr-3 transition-colors";
    return isOwner ? (
      <Link
        href={profileHref}
        title="Open business profile settings"
        aria-label={`${userName}, ${roleLabel} — open business profile`}
        className={cx(base, "hover:border-ink")}
      >
        {inner}
      </Link>
    ) : (
      <div className={base}>{inner}</div>
    );
  };

  return (
    <div className="min-h-dvh bg-plaster lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <Suspense fallback={null}>
        <OwnerTabProbe onTab={handleOwnerTab} />
      </Suspense>

      {/* Large screens: sidebar with navigation and only a Logout at the bottom */}
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-fresh-coat px-4 py-4 lg:flex">
        <Brand href="/dashboard" className="px-1" />
        <nav
          aria-label="Main navigation"
          className="mt-6 flex flex-1 flex-col gap-5"
        >
          {groups.map((group) => (
            <div key={group.id}>
              <p className="px-3 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                <NavLinks
                  items={group.items}
                  variant="sidebar"
                  active={(item) => isItemActive(item, pathname, ownerTab)}
                />
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-5 border-t border-line pt-4">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-fresh-coat px-4 text-sm font-bold text-ink transition-colors hover:border-ink"
          >
            <Icon name="logout" className="size-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Everything to the right of the sidebar */}
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-plaster/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <div className="lg:hidden">
              <Brand href="/dashboard" />
            </div>
            <div className="hidden min-w-0 lg:block">
              {!pathname.startsWith("/owner") ? (
                <p className="truncate font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
                  {pageLabel}
                </p>
              ) : null}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <div className="hidden sm:block">{identityChip()}</div>
              <ShellPill offlinePreview={offlinePreview} compact />
              <button
                type="button"
                aria-expanded={drawerOpen}
                aria-controls="app-mobile-drawer"
                aria-label={drawerOpen ? "Close menu" : "Open menu"}
                onClick={() => setDrawerOpen((open) => !open)}
                className="grid size-10 place-items-center rounded-full border border-line-strong bg-fresh-coat text-ink transition-colors hover:border-ink md:hidden"
              >
                <Icon name={drawerOpen ? "close" : "menu"} className="size-5" />
              </button>
            </div>
          </div>

          {/* Medium screens: top navigation rail */}
          <nav
            aria-label="Section navigation"
            className="no-scrollbar hidden items-center gap-1 overflow-x-auto border-t border-line/70 px-4 py-2 sm:px-6 md:flex lg:hidden"
          >
            {groups
              .flatMap((group) => group.items)
              .map((item) => {
                const isActive = isItemActive(item, pathname, ownerTab);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cx(
                      "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-bold transition-colors",
                      isActive
                        ? "bg-enamel-green text-plaster"
                        : "text-ink/80 hover:bg-enamel-50 hover:text-ink",
                    )}
                  >
                    <Icon
                      name={item.icon}
                      className={cx(
                        "size-4",
                        isActive ? "text-amber-200" : "text-muted",
                      )}
                    />
                    {item.shortLabel}
                  </Link>
                );
              })}
          </nav>
        </header>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      {/* Phones: slide-in drawer */}
      {drawerOpen ? (
        <div
          id="app-mobile-drawer"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
            className="fade-in absolute inset-0 cursor-default bg-ink/50"
          />
          <div className="sheet-in absolute inset-y-0 right-0 flex w-[min(21rem,88vw)] flex-col overflow-y-auto border-l border-line bg-fresh-coat p-4 shadow-[-18px_0_40px_rgba(20,25,23,0.2)]">
            <div className="flex items-center justify-between gap-3">
              <Brand href="/dashboard" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="grid size-10 place-items-center rounded-full border border-line-strong text-ink"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            <div className="mt-4" onClick={() => setDrawerOpen(false)}>
              {identityChip()}
            </div>

            <nav
              aria-label="Mobile navigation"
              className="mt-5 flex flex-1 flex-col gap-5"
            >
              {groups.map((group) => (
                <div key={group.id}>
                  <p className="px-3 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                    {group.label}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    <NavLinks
                      items={group.items}
                      variant="drawer"
                      active={(item) => isItemActive(item, pathname, ownerTab)}
                      onNavigate={() => setDrawerOpen(false)}
                    />
                  </div>
                </div>
              ))}
            </nav>

            <div className="mt-5 border-t border-line pt-4">
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-fresh-coat px-4 text-sm font-bold text-ink transition-colors hover:border-ink"
              >
                <Icon name="logout" className="size-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface AppShellProps {
  children: ReactNode;
  /** For tests / offline previews: show the connection pill as offline. */
  offlinePreview?: boolean;
}

/** Signed-in shell: picks the right navigation layout and guards the session. */
export function AppShell(props: AppShellProps) {
  return <AppShellInner {...props} />;
}

/** Whole-shell loading skeleton. */
export function AppShell_Loading() {
  return <ShellSkeleton label="Loading NtangoPOS" />;
}

/** Offline variant: the same shell, never hiding navigation behind the network. */
export function AppShell_Offline({ children }: { children: ReactNode }) {
  return <AppShellInner offlinePreview>{children}</AppShellInner>;
}
