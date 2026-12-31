"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Field, Notice, cx, inputClass } from "@/components/ui";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote, UsageChip } from "./owner-ui";

/** Staff & PINs: one owner, cashiers bound to a branch, 4-digit PINs. */
export function StaffSection() {
  const { state, store } = usePos();
  const owner = state.staff.find((member) => member.role === "owner");
  const cashiers = state.staff.filter((member) => member.role === "cashier");

  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState(
    state.branches.find((branch) => branch.open)?.id ?? "",
  );
  const [pin, setPin] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const [resetId, setResetId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [resetError, setResetError] = useState<{ id: string; message: string } | null>(null);

  const openBranches = state.branches.filter((branch) => branch.open);
  const atSeatLimit = state.staff.length >= state.tenant.flags.maxUsers;
  const selectedBranchId = openBranches.some((branch) => branch.id === branchId)
    ? branchId
    : (openBranches[0]?.id ?? "");

  function submitCashier() {
    const result = store.addStaff({ name, branchId: selectedBranchId, pin });
    if (result.ok) {
      setSaved(`${name.trim()} added as a cashier. Share the PIN in person.`);
      setName("");
      setPin("");
      setAddError(null);
    } else {
      setAddError(result.error);
      setSaved(null);
    }
  }

  function submitPin(staffId: string, staffName: string) {
    const result = store.setStaffPin(staffId, pinDraft);
    if (result.ok) {
      setSaved(`${staffName}'s PIN was reset.`);
      setResetId(null);
      setPinDraft("");
      setResetError(null);
    } else {
      setResetError({ id: staffId, message: result.error });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Staff & PINs"
        description="Cashiers sign in with a 4-digit PIN at their own branch. Owners see PINs here so they can hand them over in person."
        action={<UsageChip label="Staff seats" used={state.staff.length} limit={state.tenant.flags.maxUsers} />}
      >
        {owner ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-enamel-green px-4 py-3.5 text-plaster">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-plaster/15">
                <Icon name="owner" className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/70">Owner</p>
                <p className="truncate font-display text-lg font-extrabold leading-tight">{owner.name}</p>
              </div>
            </div>
            <span className="rounded-full bg-amber px-3 py-1 text-xs font-extrabold text-ink">Full access · no PIN</span>
          </div>
        ) : null}

        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cashiers.map((member) => {
            const branch = state.branches.find((b) => b.id === member.branchId);
            const isResetting = resetId === member.id;
            return (
              <li
                key={member.id}
                className={cx(
                  "flex flex-col rounded-[18px] border p-4",
                  member.active ? "border-line bg-plaster/45" : "border-dashed border-line-strong bg-plaster/70",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-extrabold leading-tight text-ink">
                      {member.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {branch ? `${branch.name} · ${branch.code}` : "Unassigned"}
                    </p>
                  </div>
                  {member.active ? <Badge tone="green">Active</Badge> : <Badge tone="neutral">Deactivated</Badge>}
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] bg-fresh-coat px-3 py-2.5">
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted">PIN</span>
                  <span className="tnum font-mono text-lg font-bold tracking-[0.3em] text-ink">
                    {member.pin ?? "————"}
                  </span>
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
                        setPinDraft(event.target.value.replace(/\D/g, "").slice(0, 4));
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
                      <Button size="sm" disabled={pinDraft.length !== 4} onClick={() => submitPin(member.id, member.name)}>
                        Save PIN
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
                    variant={member.active ? "ghost" : "secondary"}
                    className={member.active ? "text-brick hover:bg-brick-wash" : undefined}
                    onClick={() => {
                      store.setStaffActive(member.id, !member.active);
                      setSaved(
                        member.active
                          ? `${member.name} deactivated — their PIN stops working.`
                          : `${member.name} reactivated.`,
                      );
                    }}
                  >
                    <Icon name="power" className="size-3.5" />
                    {member.active ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <SavedNote message={saved} />
      </OwnerCard>

      <OwnerCard
        title="Add a cashier"
        description="A cashier belongs to one branch. Pick a PIN nobody else uses; deactivated staff free their PIN."
      >
        {atSeatLimit ? (
          <Notice tone="amber">
            All {state.tenant.flags.maxUsers} staff seats on the {state.tenant.plan} plan are used. Deactivate someone who
            has left, or ask for a manual plan change — this never blocks selling.
          </Notice>
        ) : openBranches.length === 0 ? (
          <Notice tone="amber">Every branch is closed. Open a branch before adding a cashier.</Notice>
        ) : (
          <form
            className="grid gap-3 sm:grid-cols-[1.3fr_1fr_0.7fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              submitCashier();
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
                    {branch.name} ({branch.code})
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
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                  setAddError(null);
                }}
                placeholder="0000"
                className={cx(inputClass, "tnum font-mono font-bold tracking-[0.3em]")}
              />
            </Field>
            <Button type="submit" size="md" className="h-11" icon={<Icon name="plus" className="size-4" />}>
              Add cashier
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
  );
}
