"use client";

import { useState } from "react";
import {
  useChannels,
  useCreateChannel,
  useDeleteChannel,
  useUpdateChannel,
} from "@/api/channels";
import { apiErrorMessage } from "@/api/errors";
import type { UssdChannelDto } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { QrCode } from "@/components/qr-code";
import { Badge, Button, Field, Notice, Toggle, cx, inputClass } from "@/components/ui";
import { formatRwf } from "@/lib/money";
import { TEMPLATE_HINT, renderUssd, toTelPayload } from "@/lib/ussd";
import {
  EmptyPanel,
  HardDeleteAction,
  OwnerCard,
  OwnerQueryBoundary,
  SavedNote,
} from "./owner-ui";

type RecipientType = "merchant_code" | "phone_number";

interface ChannelDraft {
  label: string;
  recipientType: RecipientType;
  recipientValue: string;
  accountName: string;
  ussdTemplate: string;
  isActive: boolean;
}

function draftFromDto(dto: UssdChannelDto): ChannelDraft {
  return {
    label: dto.label,
    recipientType: dto.recipientType,
    recipientValue: dto.recipientValue,
    accountName: dto.accountName,
    ussdTemplate: dto.ussdTemplate,
    isActive: dto.isActive,
  };
}

/** Validation mirrors the backend contract so bad drafts never reach the API. */
function validateDraft(draft: ChannelDraft): string[] {
  const errors: string[] = [];
  const label = draft.label.trim();
  const accountName = draft.accountName.trim();
  const recipient = draft.recipientValue.trim();
  const template = draft.ussdTemplate.trim();

  if (label.length < 2) errors.push("Give the channel a label of at least 2 characters.");
  if (label.length > 80) errors.push("Keep the label under 80 characters.");
  if (accountName.length < 2) errors.push("Recipient account name is required - cashiers must see it before scanning.");
  if (accountName.length > 120) errors.push("Keep the account name under 120 characters.");

  if (!recipient) {
    errors.push(draft.recipientType === "merchant_code" ? "Merchant code is required." : "Recipient phone number is required.");
  } else if (!/^[0-9+]{3,60}$/.test(recipient)) {
    errors.push("Use digits only (and + for phone numbers), 3 to 60 characters.");
  } else if (draft.recipientType === "phone_number" && !/^\+?[0-9]{9,15}$/.test(recipient)) {
    errors.push("Enter the phone number in digits, e.g. 0788123456 or +250788123456.");
  }

  if (!template) {
    errors.push("Add the USSD template or menu code.");
  } else if (!template.startsWith("*") || !template.endsWith("#")) {
    errors.push("A USSD code starts with * and ends with #.");
  } else if (/\s/.test(template)) {
    errors.push("Remove spaces from the USSD template.");
  } else if (template.length < 5 || template.length > 160) {
    errors.push("Keep the template between 5 and 160 characters.");
  }

  for (const match of template.matchAll(/\{([^}]*)\}/g)) {
    const token = match[1];
    if (token !== "code" && token !== "phone" && token !== "amount") {
      errors.push(`Unknown placeholder {${token}}. Use {code}, {phone} or {amount}.`);
      continue;
    }
    if (token === "code" && draft.recipientType !== "merchant_code") {
      errors.push("{code} only works with a merchant code recipient.");
    }
    if (token === "phone" && draft.recipientType !== "phone_number") {
      errors.push("{phone} only works with a phone-number recipient.");
    }
  }
  return errors;
}

function previewDraft(draft: ChannelDraft, amount = 5000) {
  const ussd = renderUssd(
    draft.ussdTemplate,
    {
      recipientType: draft.recipientType === "phone_number" ? "phone" : "merchant_code",
      recipient: draft.recipientValue,
    },
    amount,
  );
  return { amountLabel: `${formatRwf(amount)} RWF`, ussd, payload: toTelPayload(ussd) };
}

/** USSD channels: editable templates per wallet. No automatic verification, ever. */
export function ChannelsSection() {
  const channelsQuery = useChannels();
  const [saved, setSaved] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const channels = channelsQuery.data ?? [];
  const activeValid = channels.filter(
    (channel) => channel.isActive && validateDraft(draftFromDto(channel)).length === 0,
  );

  return (
    <OwnerQueryBoundary query={channelsQuery} title="USSD-QR channels">
      <div className="flex flex-col gap-4">
        <OwnerCard
          title="USSD-QR channels"
          description="Each channel is a template the shop owns. The till fills in the amount, shows the raw USSD string and the account name, and the customer's phone dials it from the QR. A cashier always confirms the payment by hand after the payer's name is entered."
          action={
            <Button
              size="md"
              disabled={creating}
              icon={<Icon name="plus" className="size-4" />}
              onClick={() => {
                setCreating(true);
                setSaved(null);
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
            {activeValid.length} of {channels.length} channels are live on the till right now. Inactive or invalid
            channels are hidden from cashiers.
          </p>
          <SavedNote message={saved} />
        </OwnerCard>

        {creating ? (
          <ChannelEditor
            key="new-channel"
            channel={null}
            onDone={(message) => {
              setCreating(false);
              if (message) setSaved(message);
            }}
          />
        ) : null}

        {channels.length === 0 && !creating ? (
          <OwnerCard title="No channels yet">
            <EmptyPanel
              title="Add your first payment channel"
              body="A channel is a USSD template with the shop's merchant code or phone number. The till shows it as a QR for customers to dial."
            />
          </OwnerCard>
        ) : null}

        {channels.map((channel) => (
          <ChannelEditor
            key={channel.id}
            channel={channel}
            onSaved={(message) => setSaved(message)}
          />
        ))}
      </div>
    </OwnerQueryBoundary>
  );
}

function ChannelEditor({
  channel,
  onDone,
  onSaved,
}: {
  channel: UssdChannelDto | null;
  onDone?: (message: string | null) => void;
  onSaved?: (message: string) => void;
}) {
  const createChannel = useCreateChannel();
  const updateChannel = useUpdateChannel();
  const deleteChannel = useDeleteChannel();
  const [draft, setDraft] = useState<ChannelDraft>(() =>
    channel
      ? draftFromDto(channel)
      : {
          label: "",
          recipientType: "merchant_code",
          recipientValue: "",
          accountName: "",
          ussdTemplate: "",
          isActive: true,
        },
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedHere, setSavedHere] = useState<string | null>(null);
  const saving = createChannel.isPending || updateChannel.isPending;

  const errors = validateDraft(draft);
  const preview = previewDraft(draft);
  const valid = errors.length === 0;
  const idBase = `ch-${channel?.id ?? "new"}`;

  function patch(partial: Partial<ChannelDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
    setSaveError(null);
    setSavedHere(null);
  }

  async function save() {
    if (!valid) return;
    const body = {
      label: draft.label.trim(),
      recipientType: draft.recipientType,
      recipientValue: draft.recipientValue.trim(),
      accountName: draft.accountName.trim(),
      ussdTemplate: draft.ussdTemplate.trim(),
      isActive: draft.isActive,
    };
    try {
      let savedMessage: string;
      if (channel) {
        const updated = await updateChannel.mutateAsync({ id: channel.id, body });
        savedMessage = "Channel saved — the till uses these details for the next QR.";
        setDraft(draftFromDto(updated));
      } else {
        const created = await createChannel.mutateAsync(body);
        savedMessage = "Channel saved — the till uses these details for the next QR.";
        setDraft(draftFromDto(created));
      }
      setSaveError(null);
      setSavedHere(savedMessage);
      if (onDone) onDone(`${body.label || "Channel"} saved.`);
      if (onSaved) onSaved(`${body.label || "Channel"} saved.`);
    } catch (err) {
      setSaveError(apiErrorMessage(err, "Could not save the channel."));
      setSavedHere(null);
    }
  }

  return (
    <section
      aria-label={`Channel ${draft.label || (channel ? channel.label : "new")}`}
      className="rounded-[22px] border border-line bg-fresh-coat p-4 sm:rounded-[24px] sm:p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl font-extrabold leading-tight tracking-[-0.02em] text-ink">
              {draft.label.trim() || "New channel"}
            </h3>
            {draft.isActive ? (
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
            checked={draft.isActive}
            onChange={(next) => patch({ isActive: next })}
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
              <option value="phone_number">Phone number — fills {"{phone}"}</option>
            </select>
          </Field>
          <Field
            label={draft.recipientType === "merchant_code" ? "Merchant / till code" : "Recipient phone number"}
            htmlFor={`${idBase}-recipient`}
          >
            <input
              id={`${idBase}-recipient`}
              value={draft.recipientValue}
              onChange={(event) => patch({ recipientValue: event.target.value })}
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
              value={draft.ussdTemplate}
              onChange={(event) => patch({ ussdTemplate: event.target.value })}
              placeholder="*182*8*1*{code}*{amount}#"
              autoComplete="off"
              spellCheck={false}
              className={cx(inputClass, "font-mono font-bold")}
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
            <Button
              onClick={() => void save()}
              disabled={!valid || saving}
              icon={<Icon name="check" className="size-4" />}
            >
              {saving ? "Saving…" : "Save channel"}
            </Button>
            {onDone ? (
              <Button variant="secondary" onClick={() => onDone(null)}>
                Cancel
              </Button>
            ) : null}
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
          {channel ? (
            <HardDeleteAction
              description={`Permanently remove ${channel.label}? This only works when at most 3 payment records reference it. Otherwise switch it off the till instead.`}
              onConfirm={async () => {
                await deleteChannel.mutateAsync(channel.id);
                if (onSaved) onSaved(`${channel.label} permanently deleted.`);
              }}
            />
          ) : null}
        </aside>
      </div>
    </section>
  );
}
