"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { QrCode } from "@/components/qr-code";
import { Badge, Button, Field, Notice, Toggle, cx, inputClass } from "@/components/ui";
import { TEMPLATE_HINT, previewChannel, validateChannel } from "@/lib/ussd";
import type { RecipientType, UssdChannel } from "@/lib/types";
import { usePos } from "@/state/pos-store";
import { OwnerCard, SavedNote } from "./owner-ui";

/** USSD channels: editable templates per wallet. No automatic verification, ever. */
export function ChannelsSection() {
  const { state, store } = usePos();
  const [saved, setSaved] = useState<string | null>(null);

  const activeValid = state.channels.filter((channel) => channel.active && validateChannel(channel).length === 0);

  return (
    <div className="flex flex-col gap-4">
      <OwnerCard
        title="USSD-QR channels"
        description="Each channel is a template the shop owns. The till fills in the amount, shows the raw USSD string and the account name, and the customer's phone dials it from the QR. A cashier always confirms the payment by hand after the payer's name is entered."
        action={
          <Button
            size="md"
            icon={<Icon name="plus" className="size-4" />}
            onClick={() => {
              store.addChannel();
              setSaved("New channel draft added at the bottom — fill it in, switch it active and save.");
            }}
          >
            Add channel
          </Button>
        }
      >
        <div className="grid gap-2 rounded-[16px] bg-plaster px-4 py-3.5 text-xs leading-relaxed text-muted sm:grid-cols-2">
          <p>
            <span className="font-bold text-ink">{TEMPLATE_HINT}</span> The QR is a{" "}
            <span className="font-mono text-ink">tel:</span> payload: <span className="font-mono text-ink">#</span>{" "}
            becomes <span className="font-mono text-ink">%23</span> and <span className="font-mono text-ink">*</span>{" "}
            stays raw.
          </p>
          <p>
            Sample codes (MTN MoMoPay, Airtel, BK) are starting points only. Test every real merchant code with a small
            live payment at onboarding before the pilot opens.
          </p>
        </div>
        <p className="mt-3 text-xs font-semibold text-muted">
          {activeValid.length} of {state.channels.length} channels are live on the till right now. Inactive or invalid
          channels are hidden from cashiers.
        </p>
        <SavedNote message={saved} />
      </OwnerCard>

      {state.channels.map((channel) => (
        <ChannelCard
          key={channel.id}
          channel={channel}
          onSaved={(message) => setSaved(message)}
        />
      ))}
    </div>
  );
}

function ChannelCard({
  channel,
  onSaved,
}: {
  channel: UssdChannel;
  onSaved: (message: string) => void;
}) {
  const { store } = usePos();
  const [draft, setDraft] = useState<UssdChannel>(channel);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedHere, setSavedHere] = useState<string | null>(null);

  const errors = validateChannel(draft);
  const preview = previewChannel(draft, 5000);
  const valid = errors.length === 0;
  const idBase = `ch-${channel.id}`;

  function patch(partial: Partial<UssdChannel>) {
    setDraft((current) => ({ ...current, ...partial }));
    setSaveError(null);
    setSavedHere(null);
  }

  function save() {
    const result = store.saveChannel(draft);
    if (result.ok) {
      setDraft((current) => ({
        ...current,
        label: current.label.trim(),
        recipient: current.recipient.trim(),
        template: current.template.trim(),
        accountName: current.accountName.trim(),
        note: current.note.trim(),
      }));
      setSaveError(null);
      setSavedHere("Channel saved — the till uses these details for the next QR.");
      onSaved(`${draft.label.trim() || "Channel"} saved.`);
    } else {
      setSaveError(result.error);
      setSavedHere(null);
    }
  }

  return (
    <section
      aria-label={`Channel ${channel.label}`}
      className="rounded-[22px] border border-line bg-fresh-coat p-4 sm:rounded-[24px] sm:p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl font-extrabold leading-tight tracking-[-0.02em] text-ink">
              {draft.label.trim() || "Untitled channel"}
            </h3>
            {draft.active ? (
              valid ? (
                <Badge tone="green">Live on till</Badge>
              ) : (
                <Badge tone="amber">Active but needs fixing</Badge>
              )
            ) : (
              <Badge tone="neutral">Off the till</Badge>
            )}
          </div>
          <p className="mt-1 text-xs leading-snug text-muted">
            Edits are a draft until you press <span className="font-bold text-ink">Save channel</span>.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-plaster px-3 py-1.5">
          <span id={`${idBase}-active`} className="text-xs font-bold text-ink">
            Show on till
          </span>
          <Toggle
            checked={draft.active}
            onChange={(next) => patch({ active: next })}
            label={`Show ${draft.label || "channel"} on till`}
            describedBy={`${idBase}-active`}
          />
        </div>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Label cashiers see" htmlFor={`${idBase}-label`}>
            <input
              id={`${idBase}-label`}
              value={draft.label}
              onChange={(event) => patch({ label: event.target.value })}
              placeholder="e.g. MTN MoMoPay"
              autoComplete="off"
              className={inputClass}
            />
          </Field>
          <Field label="Account name shown before scanning" htmlFor={`${idBase}-account`}>
            <input
              id={`${idBase}-account`}
              value={draft.accountName}
              onChange={(event) => patch({ accountName: event.target.value })}
              placeholder="e.g. NTANGO STAPLES LTD"
              autoComplete="off"
              className={cx(inputClass, "font-semibold")}
            />
          </Field>
          <Field label="Recipient type" htmlFor={`${idBase}-rtype`}>
            <select
              id={`${idBase}-rtype`}
              value={draft.recipientType}
              onChange={(event) => patch({ recipientType: event.target.value as RecipientType })}
              className={inputClass}
            >
              <option value="merchant_code">Merchant code — fills {"{code}"}</option>
              <option value="phone">Phone number — fills {"{phone}"}</option>
            </select>
          </Field>
          <Field
            label={draft.recipientType === "merchant_code" ? "Merchant / till code" : "Recipient phone number"}
            htmlFor={`${idBase}-recipient`}
          >
            <input
              id={`${idBase}-recipient`}
              value={draft.recipient}
              onChange={(event) => patch({ recipient: event.target.value })}
              placeholder={draft.recipientType === "merchant_code" ? "e.g. 123456" : "e.g. 0788123456"}
              autoComplete="off"
              spellCheck={false}
              className={cx(inputClass, "font-mono font-bold")}
            />
          </Field>
          <Field
            label="USSD template or menu code"
            htmlFor={`${idBase}-template`}
            className="sm:col-span-2"
            hint="Must start with * and end with #. Placeholders: {code} or {phone}, and {amount}."
          >
            <input
              id={`${idBase}-template`}
              value={draft.template}
              onChange={(event) => patch({ template: event.target.value })}
              placeholder="*182*8*1*{code}*{amount}#"
              autoComplete="off"
              spellCheck={false}
              className={cx(inputClass, "font-mono font-bold")}
            />
          </Field>
          <Field
            label="Setup note (for you, not shown to customers)"
            htmlFor={`${idBase}-note`}
            className="sm:col-span-2"
          >
            <textarea
              id={`${idBase}-note`}
              value={draft.note}
              onChange={(event) => patch({ note: event.target.value })}
              rows={2}
              placeholder="e.g. Confirm this code with the provider at onboarding."
              className={cx(inputClass, "h-auto min-h-[4.5rem] py-2.5 leading-snug")}
            />
          </Field>
        </div>

        <aside aria-label="Live preview" className="flex flex-col gap-3">
          <div className="rounded-[18px] bg-ink p-4 text-plaster">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/65">Live preview</p>
                <p className="mt-0.5 text-sm font-bold">Sample sale · {preview.amountLabel}</p>
              </div>
              {valid ? (
                <QrCode
                  value={preview.payload}
                  label={`Sample QR for ${draft.label || "channel"}`}
                  className="size-16 shrink-0 rounded-[8px]"
                />
              ) : null}
            </div>
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/65">Raw USSD string</p>
            <p className="mt-1 break-all rounded-[10px] bg-plaster/10 px-2.5 py-2 font-mono text-[15px] font-bold leading-snug">
              {preview.ussd || "—"}
            </p>
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-plaster/65">QR payload (tel: link)</p>
            <p className="mt-1 break-all font-mono text-[11px] leading-snug text-plaster/85">{preview.payload}</p>
          </div>

          {valid ? (
            <p className="rounded-[14px] border border-enamel-green/25 bg-enamel-green/10 px-3.5 py-2.5 text-xs font-semibold leading-snug text-enamel-deep">
              Template looks valid. Account name on the QR screen will be{" "}
              <span className="font-bold">{draft.accountName.trim()}</span>.
            </p>
          ) : (
            <div className="rounded-[14px] border border-brick/30 bg-brick-wash px-3.5 py-3 text-xs font-semibold leading-snug text-brick">
              <p className="font-bold">Fix these before saving:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={!valid} icon={<Icon name="check" className="size-4" />}>
              Save channel
            </Button>
          </div>
          {saveError ? <Notice tone="brick">{saveError}</Notice> : null}
          {savedHere ? (
            <p
              role="status"
              className="fade-in inline-flex items-center gap-2 rounded-full bg-enamel-green/10 px-3 py-1.5 text-xs font-bold text-enamel-deep"
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-enamel-green" />
              {savedHere}
            </p>
          ) : null}
          <p className="text-[11px] leading-snug text-muted">
            The till builds a real QR from this payload with no network call, so it keeps working offline.
          </p>
        </aside>
      </div>
    </section>
  );
}
