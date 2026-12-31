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
  subtitle: "Managers see the whole shop. Cashiers go straight to the till they are bound to.",
  image: {
    src: "/images/home/contact-placeholder.svg",
    alt: "A neighbourhood shopfront in Kigali",
  },
  tabs: [
    {
      id: "owner",
      label: "Manager / Owner",
      hint: "Email and password",
    },
    {
      id: "cashier",
      label: "Cashier",
      hint: "Branch and 4-digit PIN",
    },
  ] as const satisfies readonly LoginTab[],
  owner: {
    title: "Manager sign in",
    description: "Use the owner email and password from your NtangoPOS setup.",
    emailLabel: "Email address",
    emailPlaceholder: "owner@yourshop.rw",
    passwordLabel: "Password",
    passwordPlaceholder: "Your password",
    submitLabel: "Sign in to dashboard",
    submittingLabel: "Signing in…",
  },
  cashier: {
    title: "Cashier sign in",
    description: "Pick this till's branch and your name, then enter your PIN.",
    deviceTitle: "This till device",
    deviceEmptyTitle: "No till set up on this browser yet",
    deviceEmptyBody:
      "A manager sets up each till once: sign in as a manager on this device, open the dashboard and choose the branch and cashier for this till. Then cashiers only need their PIN here.",
    manualToggle: "Enter till details manually",
    manualHelp: "Only needed when the manager gave you the shop code, branch ID and cashier ID directly.",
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
    pinLabel: "PIN",
    pinPlaceholder: "4–6 digits",
    submitLabel: "Open the till",
    submittingLabel: "Checking PIN…",
    noCashiers: "No active cashiers at this branch yet.",
    changeDevice: "Use a different till",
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

export const passwordRule = {
  minLength: 10,
  pattern: /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{10,}$/,
  pinPattern: /^\d{4,6}$/,
} as const;
