// Content for the public home page (/). One typed object per section so the
// copy, links and image slots can be edited without touching the components.
//
// Images: prompts and specs live in IMAGE_PROMPTS.md (project root). Until the
// final pictures are dropped into public/images/home/, the page uses the
// designed SVG placeholders referenced below. Swap the `src` values when ready.

import type { IconName } from "@/components/icons";

export interface HomeAction {
  label: string;
  href: string;
  /** next/link for app routes; plain <a> for #hash and external links */
  external?: boolean;
}

export interface HomeImage {
  src: string;
  srcBetter: string;
  alt: string;
  /** Final file name the design was composed for (see IMAGE_PROMPTS.md). */
  suggestedFile: string;
}

export interface HomeFeature {
  id: string;
  title: string;
  body: string;
  icon: IconName;
  /** tonal styling only: soft tints, never a saturated block */
  tone: "enamel" | "amber" | "ink" | "brick";
}

export interface HomeStep {
  number: string;
  title: string;
  body: string;
  icon: IconName;
}

export const homeHero = {
  eyebrow: "Built for Rwandan shops",
  headline: "Keep selling even when the internet drops.",
  subheadline:
    "A fast, offline-first POS for Rwandan shops. Ring up cash and USSD QR sales on any Android tablet or phone, track stock across branches, and print clean receipts.",
  primaryAction: { label: "Log In to Your Shop", href: "/login" } as HomeAction,
  secondaryAction: {
    label: "Contact to Get Set Up",
    href: "#contact",
    external: true,
  } as HomeAction,
  image: {
    src: "/images/home/hero-placeholder.svg",
    srcBetter:
      "https://pub-f8f956d122264a638957943a6b0d48d5.r2.dev/test/hero-counter.webp",
    alt: "A shopkeeper at a bright neighbourhood shop counter ringing up a sale on a tablet",
    suggestedFile: "hero-counter.webp",
  } as HomeImage,
  trustLine:
    "Works on Android tablets and phones · No special hardware · Cash and Mobile Money",
} as const;

/** The small, honest till preview card floating over the hero image. */
export const homePreview = {
  label: "Till preview",
  shop: "Neighbourhood shop · Kigali",
  saleTitle: "Sale on the till",
  lines: [
    {
      id: "line-1",
      name: "Cassava flour 1 kg",
      meta: "1 kg × 1,300",
      amount: "1,300",
    },
  ],
  shownTotalLabel: "Total on this sale",
  shownTotal: "1,300",
  currency: "RWF",
  roundNote: "Each line rounds up to 100 RWF",
  paymentRow: { cashLabel: "Cash", ussdLabel: "USSD QR", cashActive: false },
  badges: [
    { id: "ussd", label: "USSD QR ready", tone: "amber" as const },
    { id: "offline", label: "Offline Ready", tone: "enamel" as const },
  ],
  sampleCaption: "Sample sale · 1,300 RWF",
} as const;

export const homeFeatures: {
  title: string;
  subtitle: string;
  items: readonly HomeFeature[];
} = {
  title: "What you get",
  subtitle:
    "The everyday things a shop needs to keep the queue moving and the books straight.",
  items: [
    {
      id: "offline",
      title: "Works Offline First",
      body: "Cashiers keep selling with zero internet; sales and stock sync automatically when connection returns.",
      icon: "wifi-off",
      tone: "enamel",
    },
    {
      id: "checkout",
      title: "Fast USSD QR & Cash Checkout",
      body: "Shows your exact merchant/phone USSD code, recipient account name, and QR code—plus automatic round-up to the next 100 RWF.",
      icon: "qr",
      tone: "amber",
    },
    {
      id: "branches",
      title: "Multi-Branch & Staff PINs",
      body: "Manage branches, assign cashier PINs, track every stock restock/adjustment, and export CSVs for your accountant.",
      icon: "branch",
      tone: "ink",
    },
    {
      id: "receipts",
      title: "Thermal & Browser Receipts",
      body: "Print clean 58mm/80mm receipts with your shop logo, phone, address, and TIN—no special printer app needed.",
      icon: "receipt",
      tone: "brick",
    },
  ],
};

export const homeSteps: {
  title: string;
  subtitle: string;
  items: readonly HomeStep[];
} = {
  title: "How to get started",
  subtitle: "Three short steps. We do the setup with you, by hand.",
  items: [
    {
      number: "1",
      title: "Reach Out",
      body: "Contact us on WhatsApp, phone, or email to tell us your shop name and number of branches.",
      icon: "chat",
    },
    {
      number: "2",
      title: "We Set Up Your Account",
      body: "We create your shop workspace and send your temporary owner login.",
      icon: "settings",
    },
    {
      number: "3",
      title: "Open & Start Selling",
      body: "Install on your Android tablet/phone in Chrome (Add to Home Screen) and start ringing up sales.",
      icon: "bolt",
    },
  ],
};

// TODO(onboarding): replace the placeholder Kigali sales line and inbox with the
// real contact details before launch. Every button below is generated from this.
const CONTACT_PHONE_E164 = "250788000000";
const CONTACT_EMAIL = "hello@ntangopos.rw";
const WHATSAPP_MESSAGE = "Hi, I want to set up NtangoPOS for my shop";

export const homeContact = {
  eyebrow: "Get NtangoPOS",
  title: "Set up your shop with us.",
  notice:
    "Accounts are set up personally for each shop—there is no self-registration.",
  body: "Tell us your shop name, where the branch is, and how many tills you need. We will set up your workspace and walk you through the first sale.",
  bullets: [
    "Guided setup with your real shop name, branches and staff PINs",
    "Your USSD merchant codes tested with a small live payment before opening",
    "Your product list and prices loaded before the first customer",
  ],
  image: {
    src: "/images/home/contact-placeholder.svg",
    srcBetter:
      "https://pub-f8f956d122264a638957943a6b0d48d5.r2.dev/test/contact-shopfront.webp",
    alt: "A warmly lit neighbourhood shopfront in Kigali at golden hour with a painted sign",
    suggestedFile: "contact-shopfront.jpg",
  } as HomeImage,
  actions: [
    {
      id: "whatsapp",
      label: "WhatsApp Us",
      hint: "Fastest reply · tell us your shop name",
      href: `https://wa.me/${CONTACT_PHONE_E164}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`,
      icon: "chat" as IconName,
      variant: "primary" as const,
      external: true,
    },
    {
      id: "call",
      label: "Call the Kigali line",
      hint: "+250 788 000 000",
      href: `tel:+${CONTACT_PHONE_E164}`,
      icon: "phone" as IconName,
      variant: "ghost" as const,
      external: true,
    },
    {
      id: "email",
      label: "Email us",
      hint: CONTACT_EMAIL,
      href: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Set up NtangoPOS for my shop")}`,
      icon: "mail" as IconName,
      variant: "ghost" as const,
      external: true,
    },
  ],
} as const;

export const homeFooter = {
  brand: "NtangoPOS",
  location: "Kigali, Rwanda",
  note: "Offline-first point of sale for Rwandan shops.",
  links: [
    { id: "home", label: "Home", href: "/" },
    { id: "contact", label: "Contact", href: "#contact", external: true },
    { id: "login", label: "Owner / Cashier Login", href: "/login" },
  ],
  legal: "NtangoPOS is a point-of-sale receipt, not an EBM/EIS fiscal invoice.",
} as const;

/** All home images in one place for preloading / prompt mapping. */
export const homeImages: readonly HomeImage[] = [
  homeHero.image,
  homeContact.image,
];
