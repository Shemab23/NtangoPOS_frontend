// Top bar of the public home page (/). Typed, static, no network needed.

export interface NavbarLink {
  id: string;
  label: string;
  href: string;
  /** visual role: plain link, quiet ghost button or filled button */
  variant: "link" | "ghost" | "primary";
  /** how the link is handled: next/link for routes, plain anchor for #hash or external */
  external?: boolean;
}

export interface NavbarContent {
  brand: {
    name: string;
    suffix: string;
    href: string;
    tagline: string;
  };
  links: readonly NavbarLink[];
  /** label of the menu toggle on phones */
  menuLabel: string;
}

export const navbar: NavbarContent = {
  brand: {
    name: "Ntango",
    suffix: "POS",
    href: "/",
    tagline: "Offline-first point of sale for Rwandan shops",
  },
  links: [
    { id: "login", label: "Log In", href: "/login", variant: "ghost" },
    { id: "get", label: "Get NtangoPOS", href: "#contact", variant: "primary" },
  ],
  menuLabel: "Menu",
};
