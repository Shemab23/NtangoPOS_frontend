"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearApiCache } from "@/api/cache";
import { isBrowserOffline, setApiToken } from "@/api/client";
import { isOfflineError } from "@/api/errors";
import {
  useCashierLogin,
  useChangeOwnerPassword,
  useOwnerLogin,
  useStaffPinLogin,
} from "@/api/auth";
import { usePublicTenants } from "@/api/public";
import type { PublicTenant } from "@/api/schemas";
import { Brand } from "@/components/brand";
import { ConnectionPill } from "@/components/app/connection-pill";
import { Icon } from "@/components/icons";
import {
  Button,
  Field,
  Notice,
  buttonClass,
  cx,
  inputClass,
} from "@/components/ui";
import { homeFeatures } from "@/data/home";
import {
  loginContent,
  loginKinds,
  passwordRule,
  type LoginRoleTab,
} from "@/data/login";
import { decodeSessionToken } from "@/lib/session-token";
import { useConnection } from "@/state/connection";
import { sessionUserFromLogin, useSession } from "@/state/session";

const copy = loginContent;
const features = homeFeatures.items.slice(0, 3);

/** Only allow in-app relative destinations after login. */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/login")
  )
    return null;
  if (value.includes("://") || value.includes("\\")) return null;
  return value;
}

function errorText(error: unknown, fallback: string): string {
  if (!error) return "";
  if (isOfflineError(error)) return copy.offline.body;
  const message = (error as { message?: string }).message;
  return message && message.trim().length > 0 ? message : fallback;
}

function initialsFor(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "S";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function BusinessLogo({ tenant, size = "md" }: { tenant: PublicTenant; size?: "sm" | "md" }) {
  const box = size === "sm" ? "size-10 rounded-[11px]" : "size-12 rounded-[13px]";
  if (tenant.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={tenant.logoUrl}
        alt={`${tenant.name} logo`}
        className={cx(box, "shrink-0 border border-line bg-fresh-coat object-cover")}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cx(
        box,
        "grid shrink-0 place-items-center bg-enamel-100 font-display text-sm font-extrabold text-enamel-800",
      )}
    >
      {initialsFor(tenant.name)}
    </span>
  );
}

function tenantPlace(tenant: PublicTenant): string {
  const branchNames = tenant.branches
    .slice(0, 2)
    .map((branch) => (branch.location ? `${branch.name} · ${branch.location}` : branch.name))
    .join(" · ");
  return branchNames || tenant.businessAddress || "Rwanda";
}

/** Business picker shared by the owner and staff tabs. Reads GET /api/public/tenants. */
function BusinessPicker({
  tenants,
  status,
  selectedSlug,
  onSelect,
  onRetry,
}: {
  tenants: PublicTenant[];
  status: "loading" | "success" | "offline" | "error";
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  onRetry: () => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(true);
  const selected = tenants.find((tenant) => tenant.slug === selectedSlug) ?? null;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return tenants;
    return tenants.filter((tenant) =>
      [
        tenant.name,
        tenant.slug,
        loginKinds[tenant.kind] ?? tenant.kind,
        tenant.businessAddress ?? "",
        ...tenant.branches.map((branch) => `${branch.name} ${branch.location ?? ""}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [tenants, search]);

  if (status === "loading") {
    return (
      <div className="mt-4 rounded-[16px] border border-line bg-plaster/60 p-3.5" aria-busy="true">
        <div className="skeleton h-3 w-36 rounded-full" />
        <div className="mt-2.5 skeleton h-12 w-full rounded-[13px]" />
        <span className="sr-only">{copy.business.loading}</span>
      </div>
    );
  }

  if (status === "error" || status === "offline") {
    return (
      <div className="mt-4 rounded-[16px] border border-amber-200 bg-amber-50 px-3.5 py-3.5" role="alert">
        <p className="text-sm font-extrabold text-ink">{copy.business.errorTitle}</p>
        <p className="mt-0.5 text-xs font-semibold leading-snug text-ink/70">{copy.business.errorBody}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900"
        >
          <Icon name="refresh" className="size-3.5" />
          {copy.business.retry}
        </button>
      </div>
    );
  }

  if (tenants.length === 0) {
    return (
      <div className="mt-4 rounded-[16px] border border-dashed border-line-strong bg-plaster/50 px-3.5 py-4 text-center">
        <p className="text-sm font-extrabold text-ink">{copy.business.emptyTitle}</p>
        <p className="mx-auto mt-1 max-w-sm text-xs font-semibold leading-snug text-muted">
          {copy.business.emptyBody}
        </p>
        <Link
          href={copy.footLink.href}
          className="mt-2 inline-flex text-xs font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900"
        >
          {copy.footLink.label}
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-enamel-700">
          {copy.business.title}
        </p>
        {selected && open ? (
          <span className="truncate text-[11px] font-bold text-muted">
            {copy.business.selectedLabel}: {selected.name}
          </span>
        ) : null}
      </div>

      {selected && !open ? (
        <div className="mt-2 flex items-center gap-3 rounded-[16px] border border-enamel-200 bg-enamel-50 px-3.5 py-3">
          <BusinessLogo tenant={selected} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold leading-tight text-ink">{selected.name}</p>
            <p className="truncate text-xs font-semibold text-muted">
              {loginKinds[selected.kind] ?? selected.kind} · {tenantPlace(selected)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="shrink-0 text-xs font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900"
          >
            {copy.business.change}
          </button>
        </div>
      ) : (
        <div className="mt-2 rounded-[16px] border border-line bg-plaster/60 p-2.5">
          {tenants.length > 3 ? (
            <div className="relative mb-2">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={copy.business.searchPlaceholder}
                aria-label={copy.business.searchPlaceholder}
                autoComplete="off"
                className="h-10 w-full rounded-full border border-line-strong bg-fresh-coat pl-9 pr-3 text-sm font-semibold text-ink placeholder:text-muted/70 focus:border-enamel-green focus:outline-none focus-visible:outline-2 focus-visible:outline-enamel-green"
              />
            </div>
          ) : null}
          <div
            role="listbox"
            aria-label={copy.business.title}
            className="flex max-h-[230px] flex-col gap-1.5 overflow-y-auto"
          >
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs font-semibold text-muted">
                No business matches “{search.trim()}”.
              </p>
            ) : (
              filtered.map((tenant) => {
                const active = tenant.slug === selectedSlug;
                return (
                  <button
                    key={tenant.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onSelect(tenant.slug);
                      setOpen(false);
                    }}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-[13px] border px-3 py-2.5 text-left transition-colors",
                      active
                        ? "border-enamel-500 bg-enamel-50"
                        : "border-transparent bg-fresh-coat hover:border-line-strong",
                    )}
                  >
                    <BusinessLogo tenant={tenant} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold leading-tight text-ink">
                        {tenant.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs font-semibold text-muted">
                        {loginKinds[tenant.kind] ?? tenant.kind} · {tenantPlace(tenant)}
                      </span>
                    </span>
                    {active ? (
                      <Icon name="check" className="size-4 shrink-0 text-enamel-700" />
                    ) : (
                      <span className="shrink-0 rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-extrabold text-ink/60">
                        {copy.business.branches(tenant.branches.length)}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function VisualPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-enamel-900 text-plaster lg:flex lg:flex-col lg:justify-between lg:p-10">
      <Image
        src={copy.image.src}
        alt={copy.image.alt}
        fill
        priority
        unoptimized
        sizes="50vw"
        className="absolute inset-0 object-cover object-[70%_center]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/70 to-ink/45"
      />
      <div className="relative">
        <Brand tone="light" href="/" />
      </div>
      <div className="relative max-w-md">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-amber-200">
          {copy.eyebrow}
        </p>
        <p className="mt-3 font-display text-4xl font-extrabold leading-[1.02] tracking-[-0.035em]">
          {copy.title}
        </p>
        <p className="mt-3 text-base leading-relaxed text-plaster/80">
          {copy.subtitle}
        </p>
        <ul className="mt-6 space-y-2.5">
          {features.map((feature) => (
            <li
              key={feature.id}
              className="flex items-center gap-2.5 text-sm font-semibold text-plaster/90"
            >
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-200/20 text-amber-200"
              >
                <Icon name="check" className="size-3.5" />
              </span>
              {feature.title}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LoginFooter() {
  return (
    <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 text-sm">
      <p className="text-muted">
        {copy.footNote}{" "}
        <Link
          href={copy.footLink.href}
          className="font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900"
        >
          {copy.footLink.label}
        </Link>
      </p>
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink"
      >
        <Icon name="chevron-left" className="size-4" />
        {copy.backHome}
      </Link>
    </div>
  );
}

function FormShell({
  tab,
  onTab,
  picker,
  children,
}: {
  tab: LoginRoleTab;
  onTab: (tab: LoginRoleTab) => void;
  picker?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="w-full max-w-[460px]">
      <div className="mb-5 flex lg:hidden">
        <Brand href="/" />
      </div>
      <div className="rounded-[24px] border border-line bg-fresh-coat p-5 shadow-[0_18px_50px_rgba(20,25,23,0.08)] sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-enamel-700">
              {copy.eyebrow}
            </p>
            <p className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {copy.title}
            </p>
          </div>
          <ConnectionPill compact />
        </div>

        {picker}

        <div
          role="tablist"
          aria-label="Sign in as"
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-[16px] border border-line bg-plaster p-1.5"
        >
          {copy.tabs.map((item) => {
            const active = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`login-tab-${item.id}`}
                aria-selected={active}
                aria-controls="login-panel"
                onClick={() => onTab(item.id)}
                className={cx(
                  "flex h-12 flex-col items-center justify-center rounded-[12px] px-2 text-sm font-extrabold transition-colors",
                  active
                    ? "bg-enamel-green text-plaster"
                    : "text-ink/70 hover:bg-fresh-coat hover:text-ink",
                )}
              >
                {item.label}
                <span
                  className={cx(
                    "text-[10px] font-semibold",
                    active ? "text-plaster/70" : "text-muted",
                  )}
                >
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>

        <div
          id="login-panel"
          role="tabpanel"
          aria-labelledby={`login-tab-${tab}`}
          className="mt-5"
        >
          {children}
        </div>
      </div>
      <LoginFooter />
    </div>
  );
}

function PageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-plaster lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <VisualPanel />
      <main
        id="main"
        className="flex items-center justify-center px-4 py-8 sm:px-8"
      >
        {children}
      </main>
    </div>
  );
}

interface PendingOwner {
  token: string;
  email: string;
  temporaryPassword: string;
}

/** Actual login screen (client). `initialTab` / `initialManual` exist for tests and deep links. */
export function LoginScreen({
  initialTab = "owner",
  initialManual = false,
}: { initialTab?: LoginRoleTab; initialManual?: boolean } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const session = useSession();
  const connection = useConnection();
  const offline = isBrowserOffline();
  const nextParam = searchParams?.get("next") ?? null;
  const nextPath = safeNextPath(nextParam);

  const [tab, setTab] = useState<LoginRoleTab>(initialTab);
  const [pendingOwner, setPendingOwner] = useState<PendingOwner | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [autoPicked, setAutoPicked] = useState(false);

  // ---- owner form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ownerError, setOwnerError] = useState("");

  // ---- cashier form state
  const [manual, setManual] = useState(initialManual);
  const [pin, setPin] = useState("");
  const [cashierError, setCashierError] = useState("");

  const tenantsQuery = usePublicTenants(!offline && !pendingOwner);
  const tenants = useMemo(() => tenantsQuery.data ?? [], [tenantsQuery.data]);
  const selectedTenant = tenants.find((tenant) => tenant.slug === selectedSlug) ?? null;

  const ownerLogin = useOwnerLogin({});
  const changePassword = useChangeOwnerPassword({});
  const cashierLogin = useCashierLogin({});
  const staffPinLogin = useStaffPinLogin({});

  // Preselect: the till device's business first, otherwise auto-pick a single shop.
  useEffect(() => {
    if (autoPicked || tenants.length === 0) return;
    const deviceSlug = session.tillDevice?.tenantSlug ?? null;
    if (deviceSlug && tenants.some((tenant) => tenant.slug === deviceSlug)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedSlug(deviceSlug);
      setAutoPicked(true);
      return;
    }
    if (tenants.length === 1) {
      setSelectedSlug(tenants[0]!.slug);
      setAutoPicked(true);
    }
  }, [tenants, session.tillDevice, autoPicked]);

  function finishSignIn(
    token: string,
    user: NonNullable<ReturnType<typeof sessionUserFromLogin>>,
    destination: string,
  ) {
    clearApiCache();
    queryClient.clear();
    session.saveSession({ token, user });
    router.replace(destination);
  }

  // Already signed in (e.g. came back to /login with a valid session).
  useEffect(() => {
    if (pendingOwner) return;
    if (session.status !== "authenticated" || !session.claims) return;
    if (session.claims.mustChangePassword) return;
    const destination =
      nextPath ?? (session.role === "cashier" ? "/till" : "/dashboard");
    router.replace(destination);
  }, [
    pendingOwner,
    session.status,
    session.claims,
    session.role,
    nextPath,
    router,
  ]);

  async function onOwnerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOwnerError("");
    if (!selectedTenant) {
      setOwnerError(copy.owner.noBusiness);
      return;
    }
    try {
      const data = await ownerLogin.mutateAsync({
        email: email.trim(),
        password,
        tenantSlug: selectedTenant.slug,
      });
      const claims = decodeSessionToken(data.token);
      const mustChange =
        data.mustChangePassword || claims?.mustChangePassword === true;
      if (mustChange) {
        // The temporary token can only change the password; hold it in memory.
        setCurrentPassword(password);
        setPendingOwner({
          token: data.token,
          email: email.trim(),
          temporaryPassword: password,
        });
        // Set the in-memory bearer so the change-password mutation can use it.
        setApiToken(data.token);
        return;
      }
      const user = sessionUserFromLogin({
        id: data.user.id,
        name: data.user.name,
        email: data.user.email ?? email.trim(),
        role: "owner",
        tenantName: data.tenant.name,
        tenantSlug: data.tenant.slug,
        tenantLogoUrl: data.tenant.logoUrl ?? null,
        tenantKind: data.tenant.kind,
      });
      finishSignIn(data.token, user, nextPath ?? "/dashboard");
    } catch (error) {
      setOwnerError(
        errorText(
          error,
          "We could not sign you in. Check your email and password.",
        ),
      );
    }
  }

  async function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingOwner) return;
    setOwnerError("");
    if (!passwordRule.pattern.test(newPassword)) {
      setOwnerError(copy.changePassword.weak);
      return;
    }
    if (newPassword !== confirmPassword) {
      setOwnerError(copy.changePassword.mismatch);
      return;
    }
    try {
      const data = await changePassword.mutateAsync({
        currentPassword,
        newPassword,
      });
      const user = sessionUserFromLogin({
        id: data.user.id,
        name: data.user.name,
        email: data.user.email ?? pendingOwner.email,
        role: "owner",
        tenantName: selectedTenant?.name ?? null,
        tenantSlug: selectedTenant?.slug ?? null,
        tenantLogoUrl: selectedTenant?.logoUrl ?? null,
        tenantKind: selectedTenant?.kind ?? null,
      });
      setPendingOwner(null);
      finishSignIn(data.token, user, nextPath ?? "/dashboard");
    } catch (error) {
      setOwnerError(errorText(error, "We could not save your new password."));
    }
  }

  function signOutInstead() {
    setPendingOwner(null);
    setPassword("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setOwnerError("");
    setApiToken(null);
  }

  async function onCashierSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCashierError("");
    const cleanPin = pin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setCashierError("Enter the 4 to 6 digit PIN your owner gave you.");
      return;
    }

    // Till-device convenience: the browser already knows branch + cashier.
    const device = session.tillDevice;
    if (device && !manual) {
      try {
        const data = await cashierLogin.mutateAsync({
          tenantSlug: device.tenantSlug,
          branchId: device.branchId,
          userId: device.userId,
          pin: cleanPin,
        });
        const user = sessionUserFromLogin({
          id: data.user.id,
          name: data.user.name,
          email: null,
          role: "cashier",
          branchId: data.branch.id,
          tenantName: data.tenant.name,
          tenantSlug: data.tenant.slug,
          tenantLogoUrl: data.tenant.logoUrl ?? null,
          tenantKind: data.tenant.kind,
          branchName: data.branch.name,
        });
        setPin("");
        finishSignIn(data.token, user, nextPath ?? "/till");
      } catch (error) {
        setCashierError(
          errorText(error, "That PIN did not match. Check it and try again."),
        );
      }
      return;
    }

    if (!selectedTenant) {
      setCashierError(copy.cashier.noBusiness);
      return;
    }
    try {
      // Staff sign-in needs only the chosen business and the exact PIN.
      const data = await staffPinLogin.mutateAsync({
        tenantSlug: selectedTenant.slug,
        pin: cleanPin,
      });
      const user = sessionUserFromLogin({
        id: data.user.id,
        name: data.user.name,
        email: null,
        role: "cashier",
        branchId: data.branch.id,
        tenantName: data.tenant.name,
        tenantSlug: data.tenant.slug,
        tenantLogoUrl: data.tenant.logoUrl ?? null,
        tenantKind: data.tenant.kind,
        branchName: data.branch.name,
      });
      setPin("");
      finishSignIn(data.token, user, nextPath ?? "/till");
    } catch (error) {
      setCashierError(
        errorText(error, "That PIN did not match your business. Check it and try again."),
      );
    }
  }

  const offlinePanel = (
    <OfflinePanel
      canContinue={
        session.status === "authenticated" &&
        !session.claims?.mustChangePassword
      }
      onContinue={() => {
        if (session.status === "authenticated") {
          router.replace(
            nextPath ?? (session.role === "cashier" ? "/till" : "/dashboard"),
          );
        }
      }}
      onRetry={() => void connection.retry()}
    />
  );

  // Avoid flashing the forms for a session that is about to be redirected.
  if (
    !pendingOwner &&
    session.status === "authenticated" &&
    !session.claims?.mustChangePassword
  ) {
    return (
      <PageFrame>
        <div className="w-full max-w-[460px]" aria-busy="true">
          <div className="skeleton h-64 w-full rounded-[24px]" />
          <span className="sr-only">Opening your workspace</span>
        </div>
      </PageFrame>
    );
  }

  const picker = (
    <BusinessPicker
      tenants={tenants}
      status={tenantsQuery.status}
      selectedSlug={selectedSlug}
      onSelect={(slug) => {
        setSelectedSlug(slug);
        setAutoPicked(true);
        setOwnerError("");
        setCashierError("");
      }}
      onRetry={tenantsQuery.refetch}
    />
  );

  return (
    <PageFrame>
      {pendingOwner ? (
        <FormShell tab="owner" onTab={() => undefined}>
          <div className="flex items-start gap-3 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3">
            <Icon
              name="shield"
              className="mt-0.5 size-5 shrink-0 text-amber-800"
            />
            <div>
              <p className="font-display text-lg font-extrabold leading-tight text-ink">
                {copy.changePassword.title}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-ink/75">
                {copy.changePassword.description}
              </p>
            </div>
          </div>
          <form
            className="mt-4 flex flex-col gap-3.5"
            onSubmit={onChangePassword}
            noValidate
          >
            <Field
              label={copy.changePassword.currentLabel}
              htmlFor="cp-current"
            >
              <input
                id="cp-current"
                type="password"
                className={inputClass}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label={copy.changePassword.newLabel} htmlFor="cp-new">
              <input
                id="cp-new"
                type="password"
                className={inputClass}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={10}
                required
              />
            </Field>
            <Field
              label={copy.changePassword.confirmLabel}
              htmlFor="cp-confirm"
            >
              <input
                id="cp-confirm"
                type="password"
                className={inputClass}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            {ownerError ? <Notice tone="brick">{ownerError}</Notice> : null}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={changePassword.isPending}
              icon={<Icon name="shield" className="size-5" />}
            >
              {changePassword.isPending
                ? copy.changePassword.submittingLabel
                : copy.changePassword.submitLabel}
            </Button>
            <button
              type="button"
              onClick={signOutInstead}
              className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              {copy.changePassword.signOut}
            </button>
          </form>
        </FormShell>
      ) : (
        <FormShell
          tab={tab}
          onTab={(next) => {
            setTab(next);
            setOwnerError("");
            setCashierError("");
          }}
          picker={offline ? undefined : picker}
        >
          {offline ? (
            offlinePanel
          ) : tab === "owner" ? (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={onOwnerSubmit}
              noValidate
            >
              <div>
                <p className="font-display text-lg font-extrabold leading-tight text-ink">
                  {copy.owner.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {copy.owner.description}
                </p>
              </div>
              <Field label={copy.owner.emailLabel} htmlFor="owner-email">
                <input
                  id="owner-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  className={inputClass}
                  placeholder={copy.owner.emailPlaceholder}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </Field>
              <Field label={copy.owner.passwordLabel} htmlFor="owner-password">
                <input
                  id="owner-password"
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  placeholder={copy.owner.passwordPlaceholder}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </Field>
              {ownerError ? (
                <Notice
                  tone={isOfflineError(ownerLogin.error) ? "amber" : "brick"}
                >
                  {ownerError}
                </Notice>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={ownerLogin.isPending || !selectedTenant}
              >
                {ownerLogin.isPending
                  ? copy.owner.submittingLabel
                  : copy.owner.submitLabel}
                {!ownerLogin.isPending ? (
                  <Icon name="arrow-right" className="size-5" />
                ) : null}
              </Button>
              {!selectedTenant && tenants.length > 0 ? (
                <p className="text-center text-xs font-bold text-muted">
                  {copy.owner.noBusiness}
                </p>
              ) : null}
            </form>
          ) : (
            <div className="flex flex-col gap-3.5">
              <div>
                <p className="font-display text-lg font-extrabold leading-tight text-ink">
                  {copy.cashier.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {copy.cashier.description}
                </p>
              </div>

              {session.tillDevice && !manual ? (
                <form
                  className="flex flex-col gap-3.5"
                  onSubmit={onCashierSubmit}
                  noValidate
                >
                  <div className="flex items-start justify-between gap-3 rounded-[16px] border border-enamel-100 bg-enamel-50 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-enamel-700">
                        {copy.cashier.deviceTitle}
                      </p>
                      <p className="mt-1 truncate text-base font-extrabold text-ink">
                        {session.tillDevice.branchName}
                      </p>
                      <p className="truncate text-sm font-semibold text-muted">
                        {session.tillDevice.userName} ·{" "}
                        {session.tillDevice.tenantSlug}
                      </p>
                    </div>
                    <Icon
                      name="branch"
                      className="size-5 shrink-0 text-enamel-700"
                    />
                  </div>
                  <Field label={copy.cashier.pinLabel} htmlFor="cashier-pin">
                    <input
                      id="cashier-pin"
                      type="password"
                      inputMode="numeric"
                      pattern="\\d{4,6}"
                      maxLength={6}
                      autoComplete="off"
                      placeholder={copy.cashier.pinPlaceholder}
                      className={cx(
                        inputClass,
                        "tnum h-14 text-center text-2xl font-extrabold tracking-[0.3em]",
                      )}
                      value={pin}
                      onChange={(event) =>
                        setPin(
                          event.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      required
                    />
                  </Field>
                  {cashierError ? (
                    <Notice
                      tone={
                        isOfflineError(cashierLogin.error) ? "amber" : "brick"
                      }
                    >
                      {cashierError}
                    </Notice>
                  ) : null}
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={cashierLogin.isPending}
                  >
                    {cashierLogin.isPending
                      ? copy.cashier.submittingLabel
                      : copy.cashier.submitLabel}
                    {!cashierLogin.isPending ? (
                      <Icon name="arrow-right" className="size-5" />
                    ) : null}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setManual(true);
                      setCashierError("");
                    }}
                    className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
                  >
                    {copy.cashier.changeDevice}
                  </button>
                </form>
              ) : (
                <form
                  className="flex flex-col gap-3.5"
                  onSubmit={onCashierSubmit}
                  noValidate
                >
                  <Field
                    label={copy.cashier.pinLabel}
                    htmlFor="cashier-pin-manual"
                    hint={copy.cashier.pinHelp}
                  >
                    <input
                      id="cashier-pin-manual"
                      type="password"
                      inputMode="numeric"
                      pattern="\\d{4,6}"
                      maxLength={6}
                      autoComplete="off"
                      placeholder={copy.cashier.pinPlaceholder}
                      className={cx(
                        inputClass,
                        "tnum h-14 text-center text-2xl font-extrabold tracking-[0.3em]",
                      )}
                      value={pin}
                      onChange={(event) =>
                        setPin(
                          event.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      required
                    />
                  </Field>
                  {cashierError ? (
                    <Notice
                      tone={
                        isOfflineError(staffPinLogin.error) ? "amber" : "brick"
                      }
                    >
                      {cashierError}
                    </Notice>
                  ) : null}
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={staffPinLogin.isPending || !selectedTenant}
                  >
                    {staffPinLogin.isPending
                      ? copy.cashier.submittingLabel
                      : copy.cashier.submitLabel}
                    {!staffPinLogin.isPending ? (
                      <Icon name="arrow-right" className="size-5" />
                    ) : null}
                  </Button>
                  {!selectedTenant && tenants.length > 0 ? (
                    <p className="text-center text-xs font-bold text-muted">
                      {copy.cashier.noBusiness}
                    </p>
                  ) : null}
                  {session.tillDevice ? (
                    <button
                      type="button"
                      onClick={() => {
                        setManual(false);
                        setCashierError("");
                      }}
                      className="text-sm font-bold text-muted underline decoration-line-strong underline-offset-2 hover:text-ink"
                    >
                      {copy.cashier.useThisTill} ({session.tillDevice.branchName} ·{" "}
                      {session.tillDevice.userName})
                    </button>
                  ) : null}
                </form>
              )}
            </div>
          )}
        </FormShell>
      )}
    </PageFrame>
  );
}

/** Offline panel: honest notice, retry, and continuing an already-saved session. */
export function LoginScreen_Offline({
  onRetry,
  onContinue,
  canContinue = false,
}: {
  onRetry?: () => void;
  onContinue?: () => void;
  canContinue?: boolean;
}) {
  void onRetry;
  return (
    <div className="flex flex-col gap-3" role="status">
      <div className="rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-4">
        <p className="flex items-center gap-2 font-display text-lg font-extrabold text-ink">
          <Icon name="wifi-off" className="size-5 text-amber-800" />
          {copy.offline.title}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/75">
          {copy.offline.body}
        </p>
      </div>
      {canContinue && onContinue ? (
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={onContinue}
          icon={<Icon name="arrow-right" className="size-5" />}
        >
          {copy.offline.cachedSessionAction}
        </Button>
      ) : null}
      {onRetry ? (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="w-full"
          onClick={onRetry}
          icon={<Icon name="refresh" className="size-5" />}
        >
          {copy.offline.retry}
        </Button>
      ) : null}
    </div>
  );
}

/** Offline door used inside the login card: notice, retry, optional saved session. */
function OfflinePanel({
  canContinue,
  onContinue,
  onRetry,
}: {
  canContinue: boolean;
  onContinue: () => void;
  onRetry: () => void;
}) {
  return (
    <LoginScreen_Offline
      canContinue={canContinue}
      onContinue={onContinue}
      onRetry={onRetry}
    />
  );
}

/** Whole-page loading skeleton. */
export function LoginScreen_Loading() {
  return (
    <div
      className="grid min-h-dvh bg-plaster lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="hidden bg-enamel-900 p-10 lg:flex lg:flex-col lg:justify-between">
        <div className="h-9 w-36 animate-pulse rounded-[10px] bg-plaster/15" />
        <div className="flex flex-col gap-3">
          <div className="h-3 w-28 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-12 w-4/5 animate-pulse rounded-[12px] bg-plaster/15" />
          <div className="h-4 w-full animate-pulse rounded-full bg-plaster/10" />
        </div>
      </div>
      <main id="main" className="flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[460px] rounded-[24px] border border-line bg-fresh-coat p-5 sm:p-7">
          <div className="skeleton h-3 w-24 rounded-full" />
          <div className="mt-3 skeleton h-8 w-52 rounded-[10px]" />
          <div className="mt-5 skeleton h-16 w-full rounded-[16px]" />
          <div className="mt-5 skeleton h-11 w-full rounded-[10px]" />
          <div className="mt-3 skeleton h-11 w-full rounded-[10px]" />
          <div className="mt-4 skeleton h-14 w-full rounded-full" />
        </div>
      </main>
      <span className="sr-only">Loading login</span>
    </div>
  );
}

/** Re-exported for pages that want a plain link home. */
export function LoginBackHome() {
  return (
    <Link href="/" className={buttonClass("ghost", "sm")}>
      <Icon name="chevron-left" className="size-4" />
      {copy.backHome}
    </Link>
  );
}
