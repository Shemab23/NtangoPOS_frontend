// Navigation and access rules for the signed-in app shell.
// One typed source of truth: the sidebar, the top bar, the mobile drawer, the
// dashboard quick links and the Next proxy route guard all read from here.

import type { IconName } from "@/components/icons";
import {
  isSessionExpired,
  type SessionClaims,
  type SessionRole,
} from "@/lib/session-token";

export type { SessionRole };

export interface NavItem {
  id: string;
  label: string;
  /** Short label for compact rails and breadcrumbs. */
  shortLabel: string;
  href: string;
  icon: IconName;
  /** A one-line description shown on the dashboard link cards. */
  description: string;
  /** Roles that may see the item AND be served its page. */
  roles: readonly SessionRole[];
  /** Match this query-string value when highlighting the item (e.g. owner?tab=stock). */
  tab?: string;
}

export interface NavGroup {
  id: "workspace" | "manage";
  label: string;
  items: readonly NavItem[];
}

const ALL_ROLES = ["owner", "cashier"] as const;
const OWNER_ONLY = ["owner"] as const;

/** Every signed-in role lands on the same dashboard; the links shown depend on the role. */
export const navigation: { groups: readonly NavGroup[] } = {
  groups: [
    {
      id: "workspace",
      label: "Workspace",
      items: [
        {
          id: "dashboard",
          label: "Dashboard",
          shortLabel: "Dashboard",
          href: "/dashboard",
          icon: "home",
          description: "Today's sales, what needs attention and your shortcuts.",
          roles: ALL_ROLES,
        },
        {
          id: "till",
          label: "Till",
          shortLabel: "Till",
          href: "/till",
          icon: "cash",
          description: "Ring up cash and USSD-QR sales. Works offline.",
          roles: ALL_ROLES,
        },
      ],
    },
    {
      id: "manage",
      label: "Shop desk",
      items: [
        {
          id: "profile",
          label: "Business profile",
          shortLabel: "Profile",
          href: "/owner?tab=profile",
          icon: "owner",
          description: "Your shop name, kind, logo and contact details used across the app.",
          roles: OWNER_ONLY,
          tab: "profile",
        },
        {
          id: "branches",
          label: "Branches",
          shortLabel: "Branches",
          href: "/owner?tab=branches",
          icon: "branch",
          description: "Open or close branches and watch plan limits.",
          roles: OWNER_ONLY,
          tab: "branches",
        },
        {
          id: "staff",
          label: "Staff & PINs",
          shortLabel: "Staff",
          href: "/owner?tab=staff",
          icon: "user",
          description: "Add cashiers, reset 4-digit till PINs, deactivate staff.",
          roles: OWNER_ONLY,
          tab: "staff",
        },
        {
          id: "catalogue",
          label: "Catalogue & tax",
          shortLabel: "Catalogue",
          href: "/owner?tab=catalogue",
          icon: "tag",
          description: "Products, prices, categories and VAT groups.",
          roles: OWNER_ONLY,
          tab: "catalogue",
        },
        {
          id: "stock",
          label: "Stock",
          shortLabel: "Stock",
          href: "/owner?tab=stock",
          icon: "box",
          description: "Per-branch levels, deliveries and adjustments.",
          roles: OWNER_ONLY,
          tab: "stock",
        },
        {
          id: "channels",
          label: "USSD channels",
          shortLabel: "USSD",
          href: "/owner?tab=channels",
          icon: "qr",
          description: "Editable MoMo, Airtel and BK Pay templates with a live QR preview.",
          roles: OWNER_ONLY,
          tab: "channels",
        },
        {
          id: "receipt",
          label: "Receipt & loyalty",
          shortLabel: "Receipt",
          href: "/owner?tab=receipt",
          icon: "receipt",
          description: "Slip header, logo, TIN visibility and the loyalty rule.",
          roles: OWNER_ONLY,
          tab: "receipt",
        },
        {
          id: "reports",
          label: "Reports & CSV",
          shortLabel: "Reports",
          href: "/owner?tab=reports",
          icon: "chart",
          description: "Sales by day, cashier and payment type. Export for the accountant.",
          roles: OWNER_ONLY,
          tab: "reports",
        },
        {
          id: "plan",
          label: "Plan & change log",
          shortLabel: "Plan",
          href: "/owner?tab=plan",
          icon: "settings",
          description: "Plan flags, connection status, public listing and the change log.",
          roles: OWNER_ONLY,
          tab: "plan",
        },
      ],
    },
  ],
};

/** Flat list of every nav item across groups. */
export const allNavItems: readonly NavItem[] = navigation.groups.flatMap((group) => group.items);

/** Groups trimmed to what the role may use; empty groups are dropped. */
export function navGroupsForRole(role: SessionRole): NavGroup[] {
  return navigation.groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(role)),
    }))
    .filter((group) => group.items.length > 0);
}

/** Flat list of links the role may see, for the dashboard quick links. */
export function navItemsForRole(role: SessionRole): NavItem[] {
  return navGroupsForRole(role).flatMap((group) => group.items);
}

export function canSeeItem(role: SessionRole, item: Pick<NavItem, "roles">): boolean {
  return item.roles.includes(role);
}

export function canAccessOwnerDesk(role: SessionRole): boolean {
  return role === "owner";
}

/** Labels for each role, used in the shell, dashboard and login. */
export const ROLE_LABELS: Record<SessionRole, string> = {
  owner: "Owner",
  cashier: "Cashier",
};

// ---------------------------------------------------------------------------
// Route access (used by src/proxy.ts and the app-shell guard)
// ---------------------------------------------------------------------------

export type RouteAccess =
  | { action: "allow" }
  | { action: "login"; next: string }
  | { action: "redirect"; to: string };

const PUBLIC_PATHS = ["/"] as const;
const SHARED_PROTECTED_PREFIXES = ["/dashboard", "/till", "/pay/", "/receipt/"] as const;
const OWNER_ONLY_PREFIXES = ["/owner"] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  // Compare without query/hash and only on a full segment: "/owner" matches
  // "/owner" and "/owner/..." but never "/owner-guide". A prefix ending in
  // "/" (like "/pay/") matches anything under it.
  const path = pathname.split(/[?#]/)[0] ?? pathname;
  return prefixes.some((prefix) =>
    prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`),
  );
}

export function isOwnerOnlyPath(pathname: string): boolean {
  return matchesPrefix(pathname, OWNER_ONLY_PREFIXES);
}

export function isSharedProtectedPath(pathname: string): boolean {
  return matchesPrefix(pathname, SHARED_PROTECTED_PREFIXES);
}

export function isProtectedPath(pathname: string): boolean {
  return isOwnerOnlyPath(pathname) || isSharedProtectedPath(pathname);
}

/**
 * Pure route guard: no framework imports so it can be unit tested and reused.
 * - public pages always pass;
 * - `/login` sends an already signed-in session to the dashboard;
 * - protected pages need a non-expired session (otherwise `/login?next=…`);
 * - a forced password change keeps the session on `/login` until done;
 * - owner-only pages are never served to a cashier (redirected, not rendered).
 */
export function resolveRouteAccess(
  pathname: string,
  claims: SessionClaims | null,
  now: number = Date.now(),
): RouteAccess {
  const path = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
  const signedIn = claims !== null && !isSessionExpired(claims, now);

  if (path === "/login") {
    if (signedIn && !claims.mustChangePassword) {
      return { action: "redirect", to: "/dashboard" };
    }
    return { action: "allow" };
  }

  if (PUBLIC_PATHS.includes(path as (typeof PUBLIC_PATHS)[number])) {
    return { action: "allow" };
  }

  if (!isProtectedPath(path)) {
    return { action: "allow" };
  }

  if (!signedIn) {
    return { action: "login", next: path };
  }

  if (claims.mustChangePassword) {
    return { action: "redirect", to: "/login" };
  }

  if (isOwnerOnlyPath(path) && claims.role !== "owner") {
    return { action: "redirect", to: "/dashboard?denied=owner" };
  }

  return { action: "allow" };
}
