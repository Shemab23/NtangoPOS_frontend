// Copy and static options for /login. Typed, no network.

export type LoginRoleTab = "owner" | "cashier";

export interface LoginTab {
  id: LoginRoleTab;
  label: string;
  hint: string;
}

export const loginContent = {
  eyebrow: "Welcome back",
  title: "Sign in to your shop.",
  subtitle:
    "Choose your business, then sign in as the owner with your email and password, or start to work with the staff PIN your owner gave you.",
  image: {
    src: "/images/home/contact-placeholder.svg",
    alt: "A neighbourhood shopfront in Kigali",
  },
  tabs: [
    {
      id: "owner",
      label: "Owner / Admin",
      hint: "Email and password",
    },
    {
      id: "cashier",
      label: "Start to work",
      hint: "Staff PIN only",
    },
  ] as const satisfies readonly LoginTab[],
  business: {
    title: "Choose your business",
    hint: "Pick the shop you work for. The same choice is used for owner and staff sign-in.",
    searchPlaceholder: "Search your business or area",
    loading: "Loading businesses…",
    emptyTitle: "No business is set up yet",
    emptyBody:
      "NtangoPOS accounts are created by hand for each shop. Contact us and we will set up your business first.",
    errorTitle: "We could not load the business list",
    errorBody: "Check your connection and try again.",
    retry: "Try again",
    branches: (count: number) => `${count} ${count === 1 ? "branch" : "branches"}`,
    selectedLabel: "Selected business",
    change: "Change business",
  },
  owner: {
    title: "Owner sign in",
    description: "Use the owner email and password from your NtangoPOS setup.",
    emailLabel: "Email address",
    emailPlaceholder: "owner@yourshop.rw",
    passwordLabel: "Password",
    passwordPlaceholder: "Your password",
    submitLabel: "Sign in as owner",
    submittingLabel: "Signing in…",
    noBusiness: "Choose your business above first.",
  },
  cashier: {
    title: "Start to work",
    description: "Enter the exact PIN your owner gave you. Nothing else is needed.",
    deviceTitle: "This till device",
    deviceEmptyTitle: "No till set up on this browser yet",
    deviceEmptyBody:
      "An owner can set up a till device from the dashboard for one-tap PIN sign-in. Otherwise just enter the staff PIN your owner gave you.",
    manualToggle: "Enter till details manually",
    manualHelp:
      "Enter your staff PIN only. The owner sets each person's PIN in Staff & PINs and tells you the exact digits.",
    tenantSlugLabel: "Shop code",
    tenantSlugPlaceholder: "e.g. our-shop-demo",
    branchLabel: "Branch",
    branchPlaceholder: "Choose a branch",
    staffLabel: "Cashier",
    staffPlaceholder: "Choose your name",
    branchIdLabel: "Branch ID",
    branchIdPlaceholder: "Branch UUID",
    userIdLabel: "Cashier ID",
    userIdPlaceholder: "Cashier UUID",
    pinLabel: "Staff PIN",
    pinPlaceholder: "4–6 digits",
    pinHelp: "The exact PIN your owner gave you.",
    submitLabel: "Start to work",
    submittingLabel: "Checking PIN…",
    noCashiers: "No active cashiers at this branch yet.",
    changeDevice: "Use a different business or till",
    useThisTill: "Use this till",
    noBusiness: "Choose your business above first.",
  },
  changePassword: {
    title: "Choose your own password",
    description:
      "This is your first sign in with a temporary password. Pick a new one only you know — at least 10 characters with an uppercase letter, a lowercase letter and a number.",
    currentLabel: "Temporary password",
    newLabel: "New password",
    confirmLabel: "Repeat new password",
    submitLabel: "Save password and continue",
    submittingLabel: "Saving…",
    mismatch: "The two new passwords do not match.",
    weak: "Use at least 10 characters with an uppercase letter, a lowercase letter and a number.",
    signOut: "Sign out instead",
  },
  offline: {
    title: "You are offline",
    body: "Signing in needs a connection at least once. Check your network — we will keep trying, and an existing session on this device can keep working offline.",
    cachedSessionAction: "Continue with the session saved on this device",
    retry: "Try again",
  },
  footNote: "Are you a shop owner without an account?",
  footLink: { label: "Get NtangoPOS set up", href: "/#contact" },
  backHome: "Back to home",
} as const;

export const loginKinds: Record<string, string> = {
  grocery: "Grocery",
  pharmacy: "Pharmacy",
  restaurant: "Restaurant",
  boutique: "Boutique",
  electronics: "Electronics",
  cosmetics: "Cosmetics",
  stationery: "Stationery",
  hardware: "Hardware",
  other: "Shop",
};

export const passwordRule = {
  minLength: 10,
  pattern: /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{10,}$/,
  pinPattern: /^\d{4,6}$/,
} as const;
