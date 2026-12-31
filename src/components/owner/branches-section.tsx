"use client";

import { useState } from "react";
import {
  useBranches,
  useCloseBranch,
  useCreateBranch,
  useDeleteBranch,
  useUpdateBranch,
} from "@/api/branches";
import { apiErrorMessage } from "@/api/errors";
import { branchCodeFromName } from "@/api/mappers";
import type { BranchDto } from "@/api/schemas";
import { useUsers } from "@/api/staff";
import { useTenant } from "@/api/tenant";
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

/** Branches: the shop counters, plan cap, safe closing and guarded hard delete. */
export function BranchesSection() {
  const branchesQuery = useBranches();
  const usersQuery = useUsers();
  const tenantQuery = useTenant();
  const createBranch = useCreateBranch();
  const closeBranch = useCloseBranch();
  const deleteBranch = useDeleteBranch();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<{ id: string; message: string } | null>(null);

  const branches = branchesQuery.data ?? [];
  const others = usersQuery.data ?? [];
  const tenant = tenantQuery.data ?? null;

  const activeBranches = branches.filter((branch) => branch.status === "active");
  const maxBranches = tenant?.maxBranches ?? null;
  const atLimit = maxBranches !== null && activeBranches.length >= maxBranches;

  async function submitBranch() {
    if (name.trim().length < 2) {
      setAddError("Give the branch a name of at least 2 characters.");
      setSaved(null);
      return;
    }
    try {
      const created = await createBranch.mutateAsync({
        name: name.trim(),
        location: location.trim() || null,
      });
      setSaved(`${created.name} added as an open branch.`);
      setName("");
      setLocation("");
      setAddError(null);
    } catch (err) {
      setAddError(apiErrorMessage(err, "Could not add the branch."));
      setSaved(null);
    }
  }

  async function confirmClose(branch: BranchDto) {
    try {
      await closeBranch.mutateAsync(branch.id);
      setSaved(`${branch.name} closed — history stays readable.`);
      setClosingId(null);
      setCloseError(null);
    } catch (err) {
      setCloseError({ id: branch.id, message: apiErrorMessage(err, "Could not close the branch.") });
      setClosingId(null);
    }
  }

  return (
    <OwnerQueryBoundary query={branchesQuery} title="Branches">
      <div className="flex flex-col gap-4">
        <OwnerCard
          title="Branches"
          description="Every branch keeps its own stock, cashier binding and pending QR tray. At least one branch must stay open to sell."
          action={
            maxBranches !== null ? (
              <UsageChip label="Plan limit" used={activeBranches.length} limit={maxBranches} />
            ) : null
          }
        >
          {branches.length === 0 ? (
            <EmptyPanel
              title="No branches yet"
              body="Add the first branch below. It starts open with no stock until you receive it."
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {branches.map((branch) => {
                const open = branch.status === "active";
                const cashierCount = others.filter(
                  (member) => member.role === "cashier" && member.isActive && member.branchId === branch.id,
                ).length;
                const confirming = closingId === branch.id;
                return (
                  <li
                    key={branch.id}
                    className={cx(
                      "flex flex-col rounded-[18px] border p-4",
                      open ? "border-line bg-plaster/45" : "border-dashed border-line-strong bg-plaster/70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-extrabold leading-tight text-ink">{branch.name}</p>
                        <p className="mt-0.5 text-xs leading-snug text-muted">
                          {branch.location || "No address or area set"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-[10px] bg-ink px-2 py-1 font-mono text-xs font-bold tracking-[0.08em] text-plaster">
                        {branchCodeFromName(branch.name)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {open ? (
                        <Badge tone="green">
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-enamel-green" />
                          Open
                        </Badge>
                      ) : (
                        <Badge tone="neutral">
                          <Icon name="lock" className="size-3" />
                          Closed · read-only
                        </Badge>
                      )}
                      <Badge tone="neutral">
                        {cashierCount} active {cashierCount === 1 ? "cashier" : "cashiers"}
                      </Badge>
                    </div>

                    <div className="mt-auto pt-4">
                      {open ? (
                        confirming ? (
                          <div className="rounded-[14px] border border-brick/30 bg-brick-wash p-3">
                            <p className="text-xs font-semibold leading-snug text-brick">
                              Close {branch.name}? It becomes read-only: history stays, but nobody can sell or move
                              stock here. It cannot be reopened from this screen.
                            </p>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="danger"
                                disabled={closeBranch.isPending}
                                onClick={() => void confirmClose(branch)}
                              >
                                {closeBranch.isPending ? "Closing…" : "Yes, close branch"}
                              </Button>
                              <Button size="sm" variant="secondary" onClick={() => setClosingId(null)}>
                                Keep open
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setClosingId(branch.id);
                              setCloseError(null);
                            }}
                          >
                            <Icon name="lock" className="size-3.5" />
                            Close branch…
                          </Button>
                        )
                      ) : (
                        <p className="text-xs leading-snug text-muted">
                          Kept for history and reports only. No selling, stock movements or QR confirmations.
                        </p>
                      )}
                      {closeError?.id === branch.id ? (
                        <div className="mt-2">
                          <Notice tone="brick">{closeError.message}</Notice>
                        </div>
                      ) : null}

                      <div className="mt-2">
                        <BranchEdit
                          branch={branch}
                          disabled={!open}
                          onSaved={(message) => setSaved(message)}
                        />
                      </div>
                      <div className="mt-1">
                        <HardDeleteAction
                          description={`Permanently remove ${branch.name} from the database? This only works when the branch has no sales, payments, stock movements or staff attached. Otherwise close it instead.`}
                          onConfirm={async () => {
                            await deleteBranch.mutateAsync(branch.id);
                            setSaved(`${branch.name} permanently deleted.`);
                          }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs leading-snug text-muted">
            {activeBranches.length} open {activeBranches.length === 1 ? "branch" : "branches"}. Closing is blocked while a
            branch has a live cart or a pending QR payment.
          </p>
        </OwnerCard>

        <OwnerCard
          title="Add a branch"
          description="New branches start open with no stock until you receive it."
        >
          {atLimit && tenant ? (
            <Notice tone="amber">
              The {tenant.planName} plan includes {tenant.maxBranches} branches, and all {tenant.maxBranches} are in use.
              A plan change is done by hand by the NtangoPOS team — selling, sync and basic exports carry on regardless.
            </Notice>
          ) : (
            <form
              className="grid gap-3 sm:grid-cols-[1.2fr_1.4fr_auto] sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                void submitBranch();
              }}
            >
              <Field label="Branch name" htmlFor="branch-name">
                <input
                  id="branch-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setAddError(null);
                  }}
                  placeholder="e.g. Gikondo"
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Field label="Address or area" htmlFor="branch-location">
                <input
                  id="branch-location"
                  value={location}
                  onChange={(event) => {
                    setLocation(event.target.value);
                    setAddError(null);
                  }}
                  placeholder="KK 15 Ave, Gikondo, Kigali"
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Button
                type="submit"
                size="md"
                className="h-11"
                disabled={createBranch.isPending}
                icon={<Icon name="plus" className="size-4" />}
              >
                {createBranch.isPending ? "Adding…" : "Add branch"}
              </Button>
            </form>
          )}
          {addError ? (
            <div className="mt-3">
              <Notice tone="brick">{addError}</Notice>
            </div>
          ) : null}
          <SavedNote message={saved} />
        </OwnerCard>
      </div>
    </OwnerQueryBoundary>
  );
}

/** Small inline editor for an open branch's name and location. */
function BranchEdit({
  branch,
  disabled,
  onSaved,
}: {
  branch: BranchDto;
  disabled: boolean;
  onSaved: (message: string) => void;
}) {
  const updateBranch = useUpdateBranch();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(branch.name);
  const [location, setLocation] = useState(branch.location ?? "");
  const [error, setError] = useState<string | null>(null);

  if (disabled) return null;

  if (!open) {
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setName(branch.name);
          setLocation(branch.location ?? "");
          setError(null);
          setOpen(true);
        }}
        icon={<Icon name="edit" className="size-3.5" />}
      >
        Edit details
      </Button>
    );
  }

  async function save() {
    if (name.trim().length < 2) {
      setError("Branch name must be at least 2 characters.");
      return;
    }
    try {
      await updateBranch.mutateAsync({
        id: branch.id,
        body: { name: name.trim(), location: location.trim() || null },
      });
      onSaved(`${name.trim()} updated.`);
      setOpen(false);
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update the branch."));
    }
  }

  return (
    <div className="rounded-[14px] border border-line bg-fresh-coat p-3">
      <div className="grid gap-2">
        <Field label="Branch name" htmlFor={`branch-name-${branch.id}`}>
          <input
            id={`branch-name-${branch.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="Address or area" htmlFor={`branch-location-${branch.id}`}>
          <input
            id={`branch-location-${branch.id}`}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
      </div>
      {error ? (
        <div className="mt-2">
          <Notice tone="brick">{error}</Notice>
        </div>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" disabled={updateBranch.isPending} onClick={() => void save()}>
          {updateBranch.isPending ? "Saving…" : "Save branch"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
