"use client";

import { apiErrorMessage } from "@/api/errors";
import type { AuditLogDto, TenantDto } from "@/api/schemas";
import { useUsers } from "@/api/staff";
import { useAuditLogs, useTenant } from "@/api/tenant";
import { Icon, type IconName } from "@/components/icons";
import { Badge, Button, Notice, cx } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import { useConnection } from "@/state/connection";
import { EmptyPanel, OwnerCard, OwnerQueryBoundary } from "./owner-ui";
import { PartnerListingCard } from "./partner-listing-card";

const AUDIT_COPY: Record<string, { label: string; icon: IconName; tone: "green" | "amber" | "brick" }> = {
  "auth.owner_login": { label: "Owner signed in", icon: "owner", tone: "green" },
  "auth.password_changed": { label: "Password changed", icon: "lock", tone: "green" },
  "auth.cashier_pin_reset": { label: "Cashier PIN reset", icon: "lock", tone: "amber" },
  "branch.created": { label: "Branch added", icon: "branch", tone: "green" },
  "branch.closed": { label: "Branch closed", icon: "lock", tone: "amber" },
  "stock.restocked": { label: "Stock received", icon: "plus", tone: "green" },
  "stock.adjusted": { label: "Stock adjusted", icon: "edit", tone: "amber" },
  "payment.confirmed": { label: "USSD-QR payment confirmed", icon: "check", tone: "green" },
  "payment.cancelled": { label: "USSD-QR payment cancelled", icon: "close", tone: "brick" },
  "settings.updated": { label: "Settings updated", icon: "settings", tone: "green" },
  "export.generated": { label: "Sales CSV exported", icon: "download", tone: "amber" },
  "user.deleted": { label: "Staff record deleted", icon: "trash", tone: "brick" },
  "branch.deleted": { label: "Branch deleted", icon: "trash", tone: "brick" },
  "product.deleted": { label: "Product deleted", icon: "trash", tone: "brick" },
  "category.deleted": { label: "Category deleted", icon: "trash", tone: "brick" },
  "tax_group.deleted": { label: "Tax group deleted", icon: "trash", tone: "brick" },
  "channel.deleted": { label: "Channel deleted", icon: "trash", tone: "brick" },
  "contact.report_received": { label: "Contact report received", icon: "mail", tone: "green" },
};

const TONE_CLASS: Record<"green" | "amber" | "brick", string> = {
  green: "bg-enamel-green/10 text-enamel-deep",
  amber: "bg-amber-wash text-amber-ink",
  brick: "bg-brick-wash text-brick",
};

function metadataSummary(metadata?: Record<string, unknown>): string | null {
  if (!metadata) return null;
  const parts = Object.entries(metadata)
    .slice(0, 3)
    .map(([key, value]) => {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return `${key}: ${String(value)}`;
      }
      if (Array.isArray(value)) return `${key}: ${value.map(String).join(", ")}`;
      return null;
    })
    .filter((part): part is string => part !== null);
  if (parts.length === 0) return null;
  const text = parts.join(" · ");
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

/** Plan & change log: plan flags from the API, connection health, audit trail and public listing. */
export function PlanSection() {
  const tenantQuery = useTenant();
  const auditQuery = useAuditLogs();
  const usersQuery = useUsers();
  const connection = useConnection();

  const users = usersQuery.data ?? [];
  const offline = connection.phase === "offline";
  const logs = auditQuery.data ?? [];
  const recent = logs.slice(0, 12);

  function actorName(entry: AuditLogDto): string {
    if (!entry.actorUserId) return "System";
    return users.find((member) => member.id === entry.actorUserId)?.name ?? "Staff";
  }

  return (
    <div className="flex flex-col gap-4">
      <PartnerListingCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <OwnerQueryBoundary query={tenantQuery} title="Plan & flags">
          {tenantQuery.data ? <PlanCard tenant={tenantQuery.data} /> : null}
        </OwnerQueryBoundary>

        <OwnerCard
          title="Connection"
          description="The owner desk reads and writes the shop database directly. Selling on the till keeps working offline; owner edits need a connection."
        >
          <div
            className={cx(
              "flex items-start gap-3 rounded-[18px] px-4 py-3.5",
              offline ? "bg-amber text-ink" : "bg-enamel-green/10 text-enamel-deep",
            )}
          >
            <span
              className={cx(
                "grid size-10 shrink-0 place-items-center rounded-full",
                offline ? "bg-ink text-plaster" : "bg-enamel-green text-plaster",
              )}
            >
              <Icon name={offline ? "wifi-off" : connection.phase === "reconnecting" ? "refresh" : "wifi"} className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-lg font-extrabold leading-tight">{connection.label}</p>
              <p className="mt-0.5 text-xs font-semibold leading-snug opacity-85">
                {offline
                  ? "Owner edits are paused until the connection returns. The till keeps selling on this device and queues sales to sync."
                  : connection.phase === "reconnecting"
                    ? "Trying to reach the server again. Anything you save now may wait for the connection."
                    : "Connected to the shop database. Sections load live data and show the last saved copy when offline."}
              </p>
            </div>
          </div>
          {!offline && connection.phase === "reconnecting" ? (
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={() => void connection.retry()} icon={<Icon name="refresh" className="size-4" />}>
                Retry now
              </Button>
            </div>
          ) : null}
          {offline ? (
            <div className="mt-3">
              <Notice tone="amber">
                You are viewing the owner desk offline. Sections with a saved copy show it; actions that change data wait
                for a connection.
              </Notice>
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={() => void connection.retry()} icon={<Icon name="refresh" className="size-4" />}>
                  Try again
                </Button>
              </div>
            </div>
          ) : null}
        </OwnerCard>
      </div>

      <OwnerCard
        title="Change log"
        description="A quiet trail of owner actions and payment decisions saved on the server — newest first. Cancelled QRs are logged here and in the pending tray."
      >
        {auditQuery.data === undefined ? (
          auditQuery.status === "loading" ? (
            <div aria-busy="true" aria-live="polite" className="space-y-2">
              <div className="skeleton h-12 w-full rounded-[14px]" />
              <div className="skeleton h-12 w-full rounded-[14px]" />
              <span className="sr-only">Loading the change log…</span>
            </div>
          ) : (
            <>
              <Notice tone={auditQuery.status === "offline" ? "amber" : "brick"}>
                {auditQuery.status === "offline"
                  ? "You appear to be offline and the change log has not been saved on this device yet."
                  : apiErrorMessage(auditQuery.error, "Could not load the change log.")}
              </Notice>
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={auditQuery.refetch} icon={<Icon name="refresh" className="size-4" />}>
                  Try again
                </Button>
              </div>
            </>
          )
        ) : recent.length === 0 ? (
          <EmptyPanel
            title="No changes recorded yet"
            body="Saving a channel, adjusting stock, adding a branch or confirming a QR adds a line here."
          />
        ) : (
          <>
            {auditQuery.status === "offline" ? (
              <div className="mb-3">
                <Notice tone="amber">Showing the last saved change log on this device. Reconnect to refresh it.</Notice>
              </div>
            ) : null}
            <ul className="divide-y divide-line">
              {recent.map((entry) => {
                const copy = AUDIT_COPY[entry.action] ?? {
                  label: entry.action.replace(/[._]/g, " "),
                  icon: "receipt" as IconName,
                  tone: "amber" as const,
                };
                const detail = metadataSummary(entry.metadata);
                return (
                  <li key={entry.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span
                      aria-hidden="true"
                      className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", TONE_CLASS[copy.tone])}
                    >
                      <Icon name={copy.icon} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-bold leading-snug text-ink">{copy.label}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        <span className="font-mono">{entry.action}</span> · {actorName(entry)} ·{" "}
                        {formatDateTime(entry.createdAt)}
                      </p>
                      {detail ? <p className="mt-0.5 break-words text-xs leading-snug text-muted">{detail}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            {logs.length > recent.length ? (
              <p className="mt-3 text-xs text-muted">
                Showing the latest {recent.length} of {logs.length} entries.
              </p>
            ) : null}
          </>
        )}
      </OwnerCard>
    </div>
  );
}

function PlanCard({ tenant }: { tenant: TenantDto }) {
  const planRows: Array<{
    label: string;
    detail: string;
    value: string;
    on: boolean;
  }> = [
    {
      label: "Branches",
      detail: "Each branch has its own stock, cashier and pending QR tray.",
      value: `${tenant.maxBranches} branches`,
      on: true,
    },
    {
      label: "Staff seats",
      detail: "Owner plus cashiers with 4-digit PINs.",
      value: `${tenant.maxUsers} seats`,
      on: true,
    },
    {
      label: "Sales history",
      detail: "Days of history kept in the working view.",
      value: `${tenant.historyDays} days`,
      on: true,
    },
    {
      label: "Receipt branding",
      detail: "Header line and logo at the top of the thermal receipt.",
      value: tenant.receiptBranding ? "Included" : "Not included",
      on: tenant.receiptBranding,
    },
    {
      label: "Loyalty discount rule",
      detail: "One optional owner rule on top of score-only marks.",
      value: tenant.loyaltyDiscounts ? "Included" : "Not included",
      on: tenant.loyaltyDiscounts,
    },
    {
      label: "Advanced CSV filters",
      detail: "Category and product filters in sales exports.",
      value: tenant.advancedExports ? "Included" : "Not included",
      on: tenant.advancedExports,
    },
  ];

  return (
    <OwnerCard
      title="Plan & flags"
      description="Pilot tenants are set up and changed by hand. There is no billing screen, upgrade button or monthly prompt — a plan change is a manual step by the NtangoPOS team."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-[12px] bg-enamel-green px-3 py-2 font-display text-base font-extrabold leading-none text-plaster">
          {tenant.name}
        </span>
        <Badge tone="amber">{tenant.planName}</Badge>
        <Badge tone={tenant.status === "active" ? "green" : "neutral"}>{tenant.status}</Badge>
      </div>
      <ul className="mt-3 divide-y divide-line rounded-[18px] border border-line bg-plaster/40 px-3.5">
        {planRows.map((row) => (
          <li key={row.label} className="flex items-start justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">{row.label}</p>
              <p className="text-xs leading-snug text-muted">{row.detail}</p>
            </div>
            <span
              className={cx(
                "shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold leading-none",
                row.on ? "bg-enamel-green/10 text-enamel-deep" : "bg-ink/5 text-muted line-through",
              )}
            >
              {row.value}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-snug text-muted">
        Plan limits never block selling, offline sync or a basic date-range export. They only cap adding branches and
        staff, or hide an add-on.
      </p>
    </OwnerCard>
  );
}
