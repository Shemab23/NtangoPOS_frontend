"use client";

// "Cashier sign-in on this till": a manager binds a branch + cashier to this
// browser once. After that, /login shows only that till and asks for the PIN.

import { useState, type FormEvent } from "react";
import type { BranchDto, UserDto } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { Button, Field, Notice, cx, inputClass } from "@/components/ui";
import { dashboardContent } from "@/data/dashboard";
import type { TillDevice } from "@/state/session";

const copy = dashboardContent.device;

export interface TillDeviceCardProps {
  tenantSlug: string | null;
  branches: BranchDto[];
  users: UserDto[];
  current: TillDevice | null;
  onSave: (device: TillDevice) => void;
  onClear: () => void;
  /** A local error from the parent (e.g. shop code not loaded yet). */
  error?: string | null;
}

function activeCashiersAt(users: UserDto[], branchId: string): UserDto[] {
  return users.filter((user) => user.role === "cashier" && user.isActive && user.branchId === branchId);
}

/** Actual card (pure). */
export function TillDeviceCard({ tenantSlug, branches, users, current, onSave, onClear, error }: TillDeviceCardProps) {
  const initialBranch = current?.branchId ?? "";
  const [branchId, setBranchId] = useState(initialBranch);
  const [userId, setUserId] = useState(current?.userId ?? "");
  const [localError, setLocalError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const cashiers = branchId ? activeCashiersAt(users, branchId) : [];

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);
    setJustSaved(false);
    setLocalError(null);
    if (!activeCashiersAt(users, nextBranchId).some((user) => user.id === userId)) {
      setUserId("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJustSaved(false);
    setLocalError(null);
    if (!tenantSlug) {
      setLocalError("The shop code is not available right now. Connect to the internet and refresh.");
      return;
    }
    const branch = branches.find((entry) => entry.id === branchId);
    const cashier = cashiers.find((entry) => entry.id === userId);
    if (!branch || !cashier) {
      setLocalError("Choose a branch and the cashier who will use this till.");
      return;
    }
    onSave({
      tenantSlug,
      branchId: branch.id,
      branchName: branch.name,
      userId: cashier.id,
      userName: cashier.name,
    });
    setJustSaved(true);
  }

  const shownError = localError ?? error ?? null;

  return (
    <section aria-labelledby="till-device-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-enamel-100 text-enamel-800">
          <Icon name="shield" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="till-device-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
            {copy.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{copy.body}</p>
        </div>
      </div>

      {current ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-enamel-100 bg-enamel-50 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-enamel-700">{copy.savedFor}</p>
            <p className="mt-0.5 truncate text-sm font-extrabold text-ink">
              {current.branchName} · {current.userName}
            </p>
            <p className="truncate text-xs font-semibold text-muted">Shop code: {current.tenantSlug}</p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onClear}>
            {copy.clear}
          </Button>
        </div>
      ) : null}

      <form className="mt-4 grid gap-3.5 sm:grid-cols-2 sm:items-end" onSubmit={handleSubmit} noValidate>
        <Field label={copy.branchLabel} htmlFor="till-branch">
          <select
            id="till-branch"
            className={cx(inputClass, "pr-8")}
            value={branchId}
            onChange={(event) => handleBranchChange(event.target.value)}
          >
            <option value="">— Choose a branch —</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id} disabled={branch.status !== "active"}>
                {branch.name}
                {branch.status !== "active" ? ` ${copy.closedSuffix}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label={copy.staffLabel} htmlFor="till-cashier">
          <select
            id="till-cashier"
            className={cx(inputClass, "pr-8")}
            value={userId}
            onChange={(event) => {
              setUserId(event.target.value);
              setJustSaved(false);
            }}
            disabled={!branchId}
          >
            <option value="">— Choose a cashier —</option>
            {cashiers.map((cashier) => (
              <option key={cashier.id} value={cashier.id}>
                {cashier.name}
              </option>
            ))}
          </select>
        </Field>

        {branchId && cashiers.length === 0 ? (
          <p className="text-xs font-semibold text-amber-800 sm:col-span-2">{copy.noStaff}</p>
        ) : null}

        {shownError ? (
          <div className="sm:col-span-2">
            <Notice tone="brick">{shownError}</Notice>
          </div>
        ) : null}
        {justSaved && !shownError ? (
          <div className="sm:col-span-2">
            <Notice tone="green">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="check" className="size-4" />
                {copy.saved}
              </span>
            </Notice>
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <Button type="submit" size="md" disabled={!branchId || !userId} icon={<Icon name="shield" className="size-4" />}>
            {copy.save}
          </Button>
        </div>
      </form>
    </section>
  );
}

export function TillDeviceCard_Loading() {
  return (
    <section aria-busy="true" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <div className="skeleton size-11 shrink-0 rounded-[13px]" />
        <div className="flex-1">
          <div className="skeleton h-6 w-64 max-w-full rounded-full" />
          <div className="mt-2.5 skeleton h-3.5 w-full rounded-full" />
          <div className="mt-1.5 skeleton h-3.5 w-2/3 rounded-full" />
        </div>
      </div>
      <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
        <div className="skeleton h-16 rounded-[10px]" />
        <div className="skeleton h-16 rounded-[10px]" />
      </div>
      <span className="sr-only">{copy.title}</span>
    </section>
  );
}

/** Offline: changing the bound till needs live branches + staff. */
export function TillDeviceCard_Offline() {
  return (
    <section aria-labelledby="till-device-offline-title" className="rounded-[22px] border border-line bg-fresh-coat p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-amber-wash text-amber-ink">
          <Icon name="wifi-off" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="till-device-offline-title" className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">
            {copy.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{copy.offline}</p>
        </div>
      </div>
    </section>
  );
}
