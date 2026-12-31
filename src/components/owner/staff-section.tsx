"use client";

import { useState } from "react";
import { apiErrorMessage } from "@/api/errors";
import {
  useCreateCashier,
  useDeleteCashier,
  useResetCashierPin,
  useSetCashierActive,
  useUsers,
} from "@/api/staff";
import { useBranches } from "@/api/branches";
import { useTenant } from "@/api/tenant";
import type { UserDto } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { Badge, Button, Field, Notice, cx, inputClass } from "@/components/ui";
import {
  EmptyPanel,
  HardDeleteAction,
  OwnerCard,
  OwnerQueryBoundary,
  SavedNote,
  UsageChip,
} from "./owner-ui";

const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 4);

/** Staff & PINs: owner + cashiers bound to a branch, with owner-issued 4-digit PINs. */
export function StaffSection() {
  const usersQuery = useUsers();
  const branchesQuery = useBranches();
  const tenantQuery = useTenant();
  const createCashier = useCreateCashier();
  const setActive = useSetCashierActive();
  const resetPin = useResetCashierPin();
  const deleteCashier = useDeleteCashier();

  const users = usersQuery.data ?? [];
  const branches = branchesQuery.data ?? [];
  const tenant = tenantQuery.data ?? null;

  const owners = users.filter((member) => member.role !== "cashier");
  const cashiers = users.filter((member) => member.role === "cashier");
  const openBranches = branches.filter((branch) => branch.status === "active");

  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [pin, setPin] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [resetError, setResetError] = useState<{ id: string; message: string } | null>(null);

  const selectedBranchId = openBranches.some((branch) => branch.id === branchId)
    ? branchId
    : (openBranches[0]?.id ?? "");

  const activeUsers = users.filter((member) => member.isActive).length;
  const maxUsers = tenant?.maxUsers ?? null;
  const atSeatLimit = maxUsers !== null && activeUsers >= maxUsers;

  async function submitCashier() {
    if (name.trim().length < 2) {
      setAddError("Enter the cashier's full name.");
      setSaved(null);
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setAddError("The PIN must be exactly 4 digits.");
      setSaved(null);
      return;
    }
    if (!selectedBranchId) {
      setAddError("Open a branch before adding a cashier.");
      setSaved(null);
      return;
    }
    try {
      const created = await createCashier.mutateAsync({
        name: name.trim(),
        branchId: selectedBranchId,
        pin,
      });
      setSaved(`${created.name} added as a cashier. Share PIN ${pin} in person.`);
      setName("");
      setPin("");
      setAddError(null);
    } catch (err) {
      setAddError(apiErrorMessage(err, "Could not add the cashier."));
      setSaved(null);
    }
  }

  async function submitPin(member: UserDto) {
    if (!/^\d{4}$/.test(pinDraft)) {
      setResetError({ id: member.id, message: "The PIN must be exactly 4 digits." });
      return;
    }
    try {
      await resetPin.mutateAsync({ id: member.id, newPin: pinDraft });
      setSaved(`${member.name}'s PIN was reset to ${pinDraft}. Share it in person.`);
      setResetId(null);
      setPinDraft("");
      setResetError(null);
    } catch (err) {
      setResetError({ id: member.id, message: apiErrorMessage(err, "Could not reset the PIN.") });
    }
  }

  async function toggleActive(member: UserDto) {
    try {
      await setActive.mutateAsync({ id: member.id, active: !member.isActive });
      setSaved(
        member.isActive
          ? `${member.name} deactivated — their PIN stops working.`
          : `${member.name} reactivated.`,
      );
    } catch (err) {
      setSaved(null);
      setAddError(apiErrorMessage(err, "Could not update the cashier."));
    }
  }

  return (
    <OwnerQueryBoundary query={usersQuery} title="Staff & PINs">
      <div className="flex flex-col gap-4">
        <OwnerCard
          title="Staff & PINs"
          description="Cashiers sign in with the shop they work for and the exact PIN you give them. PINs are never shown again after saving — reset one whenever you need to hand it over."
          action={maxUsers !== null ? <UsageChip label="Staff seats" used={activeUsers} limit={maxUsers} /> : null}
        >
          {owners.length > 0 ? (
            <div className="mb-3 grid gap-2">
              {owners.map((owner) => (
                <div
                  key={owner.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-enamel-green px-4 py-3.5 text-plaster"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-plaster/15">
                      <Icon name="owner" className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/70">Owner</p>
                      <p className="truncate font-display text-lg font-extrabold leading-tight">{owner.name}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber px-3 py-1 text-xs font-extrabold text-ink">
                    Full access · email sign-in
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {cashiers.length === 0 ? (
            <EmptyPanel
              title="No cashiers yet"
              body="Add a cashier below with a branch and a 4-digit PIN. They can start selling as soon as you hand over the PIN."
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {cashiers.map((member) => {
                const branch = branches.find((item) => item.id === member.branchId);
                const isResetting = resetId === member.id;
                return (
                  <li
                    key={member.id}
                    className={cx(
                      "flex flex-col rounded-[18px] border p-4",
                      member.isActive ? "border-line bg-plaster/45" : "border-dashed border-line-strong bg-plaster/70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-extrabold leading-tight text-ink">
                          {member.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {branch ? branch.name : "Unassigned branch"}
                        </p>
                      </div>
                      {member.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="neutral">Deactivated</Badge>}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] bg-fresh-coat px-3 py-2.5">
                      <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted">PIN</span>
                      <span className="font-mono text-sm font-bold tracking-[0.2em] text-ink">••••</span>
                    </div>

                    {isResetting ? (
                      <div className="mt-3 rounded-[14px] border border-line bg-fresh-coat p-3">
                        <label
                          htmlFor={`pin-${member.id}`}
                          className="block text-xs font-bold uppercase tracking-[0.08em] text-muted"
                        >
                          New 4-digit PIN for {member.name.split(" ")[0]}
                        </label>
                        <input
                          id={`pin-${member.id}`}
                          value={pinDraft}
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete="off"
                          maxLength={4}
                          onChange={(event) => {
                            setPinDraft(digitsOnly(event.target.value));
                            setResetError(null);
                          }}
                          placeholder="••••"
                          className={cx(inputClass, "tnum mt-1.5 font-mono tracking-[0.3em]")}
                        />
                        {resetError?.id === member.id ? (
                          <p className="mt-2 text-xs font-bold leading-snug text-brick" role="alert">
                            {resetError.message}
                          </p>
                        ) : null}
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            disabled={pinDraft.length !== 4 || resetPin.isPending}
                            onClick={() => void submitPin(member)}
                          >
                            {resetPin.isPending ? "Saving…" : "Save PIN"}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setResetId(null);
                              setPinDraft("");
                              setResetError(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-auto flex flex-wrap gap-2 pt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setResetId(isResetting ? null : member.id);
                          setPinDraft("");
                          setResetError(null);
                        }}
                      >
                        <Icon name="edit" className="size-3.5" />
                        {isResetting ? "Close" : "Reset PIN"}
                      </Button>
                      <Button
                        size="sm"
                        variant={member.isActive ? "ghost" : "secondary"}
                        className={member.isActive ? "text-brick hover:bg-brick-wash" : undefined}
                        disabled={setActive.isPending}
                        onClick={() => void toggleActive(member)}
                      >
                        <Icon name="power" className="size-3.5" />
                        {member.isActive ? "Deactivate" : "Reactivate"}
                      </Button>
                    </div>
                    <div className="mt-1">
                      <HardDeleteAction
                        description={`Permanently remove ${member.name} from the database? This only works when they have no sales or stock movements and at most 3 linked entries. Otherwise deactivate them instead.`}
                        onConfirm={async () => {
                          await deleteCashier.mutateAsync(member.id);
                          setSaved(`${member.name} permanently deleted.`);
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <SavedNote message={saved} />
        </OwnerCard>

        <OwnerCard
          title="Add a cashier"
          description="A cashier belongs to one branch. Pick a 4-digit PIN nobody else uses; deactivated staff free their PIN."
        >
          {atSeatLimit && tenant ? (
            <Notice tone="amber">
              All {tenant.maxUsers} staff seats on the {tenant.planName} plan are used. Deactivate someone who has left,
              or ask for a manual plan change — this never blocks selling.
            </Notice>
          ) : openBranches.length === 0 ? (
            <Notice tone="amber">Every branch is closed. Open a branch before adding a cashier.</Notice>
          ) : (
            <form
              className="grid gap-3 sm:grid-cols-[1.3fr_1fr_0.7fr_auto] sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                void submitCashier();
              }}
            >
              <Field label="Full name" htmlFor="staff-name">
                <input
                  id="staff-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setAddError(null);
                  }}
                  placeholder="e.g. Chantal Mukeshimana"
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Field label="Branch" htmlFor="staff-branch">
                <select
                  id="staff-branch"
                  value={selectedBranchId}
                  onChange={(event) => {
                    setBranchId(event.target.value);
                    setAddError(null);
                  }}
                  className={inputClass}
                >
                  {openBranches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="4-digit PIN" htmlFor="staff-pin" hint="Digits only">
                <input
                  id="staff-pin"
                  value={pin}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={4}
                  onChange={(event) => {
                    setPin(digitsOnly(event.target.value));
                    setAddError(null);
                  }}
                  placeholder="0000"
                  className={cx(inputClass, "tnum font-mono font-bold tracking-[0.3em]")}
                />
              </Field>
              <Button
                type="submit"
                size="md"
                className="h-11"
                disabled={createCashier.isPending}
                icon={<Icon name="plus" className="size-4" />}
              >
                {createCashier.isPending ? "Adding…" : "Add cashier"}
              </Button>
            </form>
          )}
          {addError ? (
            <div className="mt-3">
              <Notice tone="brick">{addError}</Notice>
            </div>
          ) : null}
        </OwnerCard>
      </div>
    </OwnerQueryBoundary>
  );
}
