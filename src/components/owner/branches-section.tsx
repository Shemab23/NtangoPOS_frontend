"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Field, Notice, cx, inputClass } from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { kigaliDay, kigaliToday } from "@/lib/time";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote, UsageChip } from "./owner-ui";

/** Branches: the three shop counters, the plan cap, and safe closing. */
export function BranchesSection() {
  const { state, store } = usePos();
  const today = kigaliToday();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<{ id: string; message: string } | null>(null);

  const atLimit = state.branches.length >= state.tenant.flags.maxBranches;
  const openCount = state.branches.filter((branch) => branch.open).length;

  function submitBranch() {
    const result = store.addBranch({ name, code, address });
    if (result.ok) {
      setSaved(`${name.trim()} (${code.trim().toUpperCase()}) added as an open branch.`);
      setName("");
      setCode("");
      setAddress("");
      setAddError(null);
    } else {
      setAddError(result.error);
      setSaved(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="Branches"
        description="Every branch keeps its own stock, cashier binding and pending QR tray. At least one branch must stay open to sell."
        action={<UsageChip label="Plan limit" used={state.branches.length} limit={state.tenant.flags.maxBranches} />}
      >
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {state.branches.map((branch) => {
            const staffCount = state.staff.filter(
              (member) => member.role === "cashier" && member.active && member.branchId === branch.id,
            ).length;
            const pending = state.intents.filter(
              (intent) => intent.branchId === branch.id && intent.status === "pending",
            ).length;
            const todaySales = state.sales.filter(
              (sale) => sale.branchId === branch.id && kigaliDay(sale.createdAt) === today,
            );
            const todayTotal = todaySales.reduce((sum, sale) => sum + sale.total, 0);
            const isActive = branch.id === state.activeBranchId;
            const confirming = closingId === branch.id;

            return (
              <li
                key={branch.id}
                className={cx(
                  "flex flex-col rounded-[18px] border p-4",
                  branch.open ? "border-line bg-plaster/45" : "border-dashed border-line-strong bg-plaster/70",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-extrabold leading-tight text-ink">{branch.name}</p>
                    <p className="mt-0.5 text-xs leading-snug text-muted">{branch.address}</p>
                  </div>
                  <span className="shrink-0 rounded-[10px] bg-ink px-2 py-1 font-mono text-xs font-bold tracking-[0.08em] text-plaster">
                    {branch.code}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {branch.open ? (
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
                  {isActive && branch.open ? <Badge tone="amber">Selling here now</Badge> : null}
                  {pending > 0 ? <Badge tone="amber">{pending} pending QR</Badge> : null}
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-[14px] bg-fresh-coat px-3 py-2.5 text-center">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Cashiers</dt>
                    <dd className="tnum mt-0.5 text-base font-extrabold text-ink">{staffCount}</dd>
                  </div>
                  <div className="border-x border-line">
                    <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Sales today</dt>
                    <dd className="tnum mt-0.5 text-base font-extrabold text-ink">{todaySales.length}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Taken today</dt>
                    <dd className="tnum mt-0.5 text-base font-extrabold text-ink">{formatRwf(todayTotal)}</dd>
                  </div>
                </dl>

                <div className="mt-auto pt-3">
                  {branch.open ? (
                    confirming ? (
                      <div className="rounded-[14px] border border-brick/30 bg-brick-wash p-3">
                        <p className="text-xs font-semibold leading-snug text-brick">
                          Close {branch.name}? It becomes read-only: history stays, but nobody can sell or move stock
                          here. It cannot be reopened from this screen.
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              const result = store.closeBranch(branch.id);
                              if (result.ok) {
                                setSaved(`${branch.name} closed — history stays readable.`);
                                setClosingId(null);
                                setCloseError(null);
                              } else {
                                setCloseError({ id: branch.id, message: result.error });
                                setClosingId(null);
                              }
                            }}
                          >
                            Yes, close branch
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
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs leading-snug text-muted">
          {openCount} open {openCount === 1 ? "branch" : "branches"}. Closing is blocked while a branch has a live
          cart or a pending QR payment.
        </p>
      </OwnerCard>

      <OwnerCard
        title="Add a branch"
        description="Branch codes prefix receipt numbers, e.g. KIM-0004. New branches start open with no stock until you receive it."
      >
        {atLimit ? (
          <Notice tone="amber">
            The {state.tenant.plan} plan includes {state.tenant.flags.maxBranches} branches, and all{" "}
            {state.tenant.flags.maxBranches} are in use. A plan change is done by hand by the NtangoPOS team — selling,
            sync and basic exports carry on regardless.
          </Notice>
        ) : (
          <form
            className="grid gap-3 sm:grid-cols-[1.2fr_0.6fr_1.4fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              submitBranch();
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
            <Field label="Short code" htmlFor="branch-code" hint="2–4 characters">
              <input
                id="branch-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4));
                  setAddError(null);
                }}
                placeholder="GIK"
                autoComplete="off"
                className={cx(inputClass, "font-mono font-bold uppercase tracking-[0.08em]")}
              />
            </Field>
            <Field label="Address or area" htmlFor="branch-address">
              <input
                id="branch-address"
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setAddError(null);
                }}
                placeholder="KK 15 Ave, Gikondo, Kigali"
                autoComplete="off"
                className={inputClass}
              />
            </Field>
            <Button type="submit" size="md" className="h-11" icon={<Icon name="plus" className="size-4" />}>
              Add branch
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
  );
}
