"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { NameAutocomplete } from "@/components/name-autocomplete";
import { QrCode } from "@/components/qr-code";
import { StatusBar } from "@/components/status-bar";
import { Badge, Button, Field, Notice, buttonClass, cx } from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { findCustomer } from "@/lib/sales";
import { formatDateTime, formatTime } from "@/lib/time";
import { toTelPayload } from "@/lib/ussd";
import { usePos } from "@/state/pos-store";

/**
 * USSD-QR payment screen. Always shows the QR, the full raw USSD string and
 * the recipient account name. Confirmation is manual and needs a payer name;
 * nothing here polls or auto-verifies a payment.
 */
export function PayClient({ intentId }: { intentId: string }) {
  const router = useRouter();
  const { state, store } = usePos();
  const [payerName, setPayerName] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const intent = state.intents.find((item) => item.id === intentId);

  function exitToTill() {
    router.push("/till");
  }

  if (!intent) {
    return (
      <>
        <StatusBar />
        <main id="main" className="mx-auto max-w-xl px-4 py-10">
          <div className="rounded-[24px] border border-line bg-fresh-coat p-6 text-center sm:p-8">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-wash text-amber-ink">
              <Icon name="qr" className="size-6" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">
              {state.hydrated ? "Payment request not found" : "Looking for this payment…"}
            </h1>
            {state.hydrated ? (
              <>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-snug text-muted">
                  It may belong to another device or branch. Pending QR codes live in the tray on the device that created
                  them.
                </p>
                <Link href="/till" className={buttonClass("primary", "lg", "mt-5")}>
                  Back to till
                </Link>
              </>
            ) : null}
          </div>
        </main>
      </>
    );
  }

  const branch = state.branches.find((b) => b.id === intent.branchId);
  const cancelledBy = intent.cancelledBy
    ? state.staff.find((member) => member.id === intent.cancelledBy)?.name ?? "Cashier"
    : null;

  if (intent.status === "cancelled") {
    return (
      <>
        <StatusBar />
        <main id="main" className="mx-auto max-w-xl px-4 py-6 sm:py-10">
          <div className="relative rounded-[24px] border border-line bg-fresh-coat p-5 sm:p-7">
            <span aria-hidden="true" className="absolute -right-px -top-px size-[73px] rounded-bl-[22px] bg-plaster" />
            <span
              aria-hidden="true"
              className="absolute right-3 top-3 grid size-12 place-items-center rounded-full bg-amber text-ink"
            >
              <Icon name="close" className="size-5" />
            </span>
            <Badge tone="brick">Cancelled QR · not confirmable</Badge>
            <h1 className="mt-3 pr-16 font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.02em] text-ink">
              This QR was cancelled.
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              Cancelled {intent.cancelledAt ? `at ${formatTime(intent.cancelledAt)}` : ""}
              {intent.cancelledAt ? ` on ${formatDateTime(intent.cancelledAt).split(",")[0]}` : ""}
              {cancelledBy ? ` by ${cancelledBy}` : ""} and logged. It can never be confirmed — even if the customer
              still has the code on their phone. The items went back to the till so the cart can be edited and a new QR
              generated.
            </p>

            <dl className="mt-5 grid gap-2 rounded-[18px] bg-plaster p-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Channel</dt>
                <dd className="font-bold text-ink">{intent.channelLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Amount</dt>
                <dd className="tnum font-bold text-ink">{formatRwf(intent.amount)} RWF</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Account name</dt>
                <dd className="text-right font-bold text-ink">{intent.accountName}</dd>
              </div>
              <div>
                <dt className="text-muted">Raw USSD on the cancelled QR</dt>
                <dd className="mt-1 break-all rounded-[10px] bg-fresh-coat px-3 py-2 font-mono text-sm font-semibold text-ink line-through decoration-brick/60">
                  {intent.ussd}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="lg" onClick={exitToTill} icon={<Icon name="arrow-right" className="size-5" />}>
                Back to the till
              </Button>
              <Link href="/till" className={buttonClass("secondary", "lg")}>
                Open pending tray
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (intent.status === "confirmed") {
    return (
      <>
        <StatusBar />
        <main id="main" className="mx-auto max-w-xl px-4 py-10">
          <div className="rounded-[24px] border border-line bg-fresh-coat p-6 text-center sm:p-8">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-enamel-green text-plaster">
              <Icon name="check" className="size-6" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">Already confirmed</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-snug text-muted">
              This {intent.channelLabel} payment of {formatRwf(intent.amount)} RWF was confirmed and recorded. It cannot
              be confirmed a second time.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {intent.saleId ? (
                <Link href={`/receipt/${intent.saleId}`} className={buttonClass("primary", "lg")}>
                  <Icon name="receipt" className="size-5" />
                  View receipt
                </Link>
              ) : null}
              <Link href="/till" className={buttonClass("secondary", "lg")}>
                Back to till
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const existingPayer = findCustomer(state.customers, payerName);
  const payerClean = payerName.trim();
  const payload = toTelPayload(intent.ussd);

  function confirm() {
    const result = store.confirmIntent(intentId, payerName);
    if (result.ok) {
      router.push(`/receipt/${result.saleId}`);
    } else {
      setConfirmError(result.error);
    }
  }

  function cancelAndReturn() {
    store.cancelIntent(intentId, { restore: true });
    setCancelOpen(false);
    router.push("/till");
  }

  return (
    <>
      <StatusBar />
      <main id="main" className="mx-auto max-w-[1180px] px-3 pb-10 pt-3 sm:px-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <Link
            href="/till"
            className="inline-flex h-11 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-ink transition-colors hover:text-enamel-green"
          >
            <Icon name="chevron-left" className="size-5" />
            Back to till
          </Link>
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">
            USSD-QR payment · {branch?.name ?? "Branch"}
          </p>
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_420px]">
          {/* Left: QR, raw USSD, account name */}
          <section aria-label="Scan to pay" className="relative rounded-[24px] border border-line bg-fresh-coat p-5 sm:p-6">
            <span aria-hidden="true" className="absolute -right-px -top-px size-[65px] rounded-bl-[22px] bg-plaster" />
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 grid size-10 place-items-center rounded-full bg-amber text-ink"
            >
              <Icon name="qr" className="size-5" />
            </span>

            <div className="flex flex-wrap items-center gap-2 pr-14">
              <Badge tone="amber">
                <Icon name="clock" className="size-3.5" />
                Awaiting confirmation
              </Badge>
              <span className="text-xs font-semibold text-muted">No automatic check — you confirm.</span>
            </div>

            <h1 className="mt-2 pr-14 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
              {intent.channelLabel} payment
            </h1>

            <div className="mt-4 flex flex-col items-center">
              <div className="w-full max-w-[300px] rounded-[20px] border border-line bg-white p-3 shadow-[0_8px_0_rgba(20,25,23,0.06)]">
                <QrCode
                  value={payload}
                  label={`QR code for ${intent.channelLabel} payment of ${formatRwf(intent.amount)} RWF`}
                  className="block h-auto w-full"
                />
              </div>
              <p className="mt-2.5 text-center text-xs leading-snug text-muted">
                Scan with the customer&apos;s phone camera, or they dial the code below.
              </p>
            </div>

            <div className="mt-4">
              <p className="text-center text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Raw USSD string
              </p>
              <p className="mt-1.5 break-all rounded-[14px] bg-ink px-4 py-3 text-center font-mono text-lg font-bold leading-snug text-plaster sm:text-xl">
                {intent.ussd}
              </p>
            </div>

            <div className="mt-4 rounded-[18px] border-2 border-ink/15 bg-plaster px-4 py-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Pay to this account name
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold leading-tight tracking-[-0.01em] text-ink">
                {intent.accountName}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted">
                <span>{intent.channelLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {intent.recipient.length > 0
                    ? `Recipient ${intent.recipient}`
                    : "Follow the wallet menu prompts"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-snug text-amber-ink">
                Ask the customer to check this name on their phone before approving. A different name means stop.
              </p>
            </div>
          </section>

          {/* Right: amount, manual confirmation, minimise / cancel */}
          <div className="flex flex-col gap-3">
            <section
              aria-label="Amount to collect"
              className="relative overflow-hidden rounded-[24px] bg-enamel-green p-5 text-plaster"
            >
              <span aria-hidden="true" className="absolute -right-px -top-px h-[57px] w-[86px] rounded-bl-[22px] bg-plaster" />
              <span
                aria-hidden="true"
                className="absolute right-3 top-3 inline-flex h-8 items-center rounded-full bg-amber px-3 text-xs font-extrabold text-ink"
              >
                RWF
              </span>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-plaster/70">Collect exactly</p>
              <p className="tnum mt-1.5 pr-16 font-display text-[44px] font-extrabold leading-none tracking-[-0.03em]">
                {formatRwf(intent.amount)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-plaster/80">
                <span>
                  {intent.lines.length} {intent.lines.length === 1 ? "line" : "lines"}
                </span>
                <span aria-hidden="true">·</span>
                <span>Opened {formatTime(intent.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span>{branch?.name ?? "Branch"}</span>
              </div>
              {intent.discount > 0 && intent.loyaltyLabel ? (
                <p className="mt-3 inline-flex rounded-full bg-amber px-3 py-1.5 text-xs font-extrabold text-ink">
                  {intent.loyaltyLabel} already applied · −{formatRwf(intent.discount)} RWF
                </p>
              ) : null}
            </section>

            <section aria-label="Confirm payment" className="rounded-[24px] border border-line bg-fresh-coat p-4 sm:p-5">
              <h2 className="font-display text-xl font-extrabold text-ink">Confirm payment</h2>
              <p className="mt-1 text-sm leading-snug text-muted">
                Only after the customer&apos;s phone shows the payment succeeded. Enter their name to confirm.
              </p>

              <div className="mt-3">
                <Field
                  label="Payer's name (required)"
                  htmlFor="payer-name"
                  hint="Pick a known customer or type a new name. A new name creates a customer."
                >
                  <NameAutocomplete
                    inputId="payer-name"
                    value={payerName}
                    onChange={(next) => {
                      setPayerName(next);
                      setConfirmError(null);
                    }}
                    customers={state.customers}
                    placeholder="e.g. Claudine Mukamana"
                    ariaLabel="Payer's name"
                  />
                </Field>
                {payerClean ? (
                  <p className="mt-2 text-xs font-bold text-ink" role="status">
                    {existingPayer ? (
                      <>
                        {existingPayer.name} · {existingPayer.marks} {existingPayer.marks === 1 ? "mark" : "marks"} →{" "}
                        {existingPayer.marks + 1} after this sale
                      </>
                    ) : (
                      <>New customer “{payerClean}” · created with 1 mark after this sale</>
                    )}
                  </p>
                ) : null}
              </div>

              {confirmError ? (
                <div className="mt-3">
                  <Notice tone="brick">{confirmError}</Notice>
                </div>
              ) : null}

              <Button
                size="lg"
                fullWidth
                className="mt-4"
                disabled={payerClean.length === 0}
                onClick={confirm}
                icon={<Icon name="check" className="size-5" />}
              >
                Confirm payment received
              </Button>
              <p className="mt-2 text-center text-xs leading-snug text-muted">
                {state.device.online
                  ? "Records the channel, cashier, time and payer, then opens the receipt."
                  : "Offline: confirmation is saved on this device and queued in the outbox."}
              </p>
            </section>

            <section aria-label="Pending or cancel" className="rounded-[24px] border border-line bg-fresh-coat p-4 sm:p-5">
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                onClick={exitToTill}
                icon={<Icon name="tray" className="size-5" />}
              >
                Minimise to tray
              </Button>
              <p className="mt-1.5 text-center text-xs leading-snug text-muted">
                Keeps this QR pending. Serve the next customer and reopen it from the tray.
              </p>

              <div className="mt-3 border-t border-line pt-3">
                {cancelOpen ? (
                  <div className="rounded-[16px] border border-brick/30 bg-brick-wash p-3.5">
                    <p className="text-sm font-semibold leading-snug text-brick">
                      Cancel this QR? It is logged and can never be confirmed afterwards. Its items go back to the till
                      so you can edit the cart and generate a new QR.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="danger" onClick={cancelAndReturn}>
                        Yes, cancel QR
                      </Button>
                      <Button variant="secondary" onClick={() => setCancelOpen(false)}>
                        Keep it pending
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className={cx(
                      "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-brick transition-colors hover:bg-brick-wash",
                    )}
                  >
                    <Icon name="close" className="size-4" />
                    Cancel QR and return items to the cart
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
