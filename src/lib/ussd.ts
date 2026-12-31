import { formatRwf } from "./money";
import type { RecipientType, UssdChannel } from "./types";

export const TEMPLATE_HINT =
  "Use {code} or {phone} for the recipient and {amount} for the RWF amount. A menu code like *500# is allowed.";

const KNOWN_PLACEHOLDERS = new Set(["code", "phone", "amount"]);

export type UssdChannelDraft = Pick<
  UssdChannel,
  "label" | "recipientType" | "recipient" | "template" | "accountName"
>;

/** Fill a channel template with recipient + integer RWF amount. Unknown tokens stay visible. */
export function renderUssd(
  template: string,
  channel: Pick<UssdChannel, "recipientType" | "recipient">,
  amount: number,
): string {
  return template
    .trim()
    .replaceAll("{amount}", String(Math.round(amount)))
    .replaceAll("{code}", channel.recipientType === "merchant_code" ? channel.recipient.trim() : "")
    .replaceAll("{phone}", channel.recipientType === "phone" ? channel.recipient.trim() : "");
}

/**
 * QR payload for a USSD string: `tel:` + raw USSD, with `#` encoded as `%23`
 * and `*` left raw. Example: *182*8*1*123456*7400# -> tel:*182*8*1*123456*7400%23
 */
export function toTelPayload(ussd: string): string {
  return `tel:${ussd.trim().replace(/#/g, "%23")}`;
}

/** Validate a channel draft. Returns human-readable errors; empty means valid. */
export function validateChannel(channel: UssdChannelDraft): string[] {
  const errors: string[] = [];
  const label = channel.label.trim();
  const accountName = channel.accountName.trim();
  const recipient = channel.recipient.trim();
  const template = channel.template.trim();

  if (label.length < 2) errors.push("Give the channel a short label customers will recognise.");
  if (accountName.length < 2) errors.push("Recipient account name is required — cashiers must see it before scanning.");

  if (!recipient) {
    errors.push(channel.recipientType === "merchant_code" ? "Merchant code is required." : "Recipient phone number is required.");
  } else if (/\s/.test(recipient)) {
    errors.push("Recipient must not contain spaces.");
  } else if (channel.recipientType === "phone") {
    if (!/^\+?[0-9]{9,15}$/.test(recipient)) errors.push("Enter the phone number in digits, e.g. 0788123456 or +250788123456.");
  } else if (!/^[A-Za-z0-9-]{3,24}$/.test(recipient)) {
    errors.push("Merchant codes are 3–24 letters or digits.");
  }

  if (!template) {
    errors.push("Add the USSD template or menu code.");
  } else if (!template.startsWith("*") || !template.endsWith("#")) {
    errors.push("A USSD code starts with * and ends with #.");
  } else if (/\s/.test(template)) {
    errors.push("Remove spaces from the USSD template.");
  }

  for (const match of template.matchAll(/\{([^}]*)\}/g)) {
    const token = match[1];
    if (!KNOWN_PLACEHOLDERS.has(token)) {
      errors.push(`Unknown placeholder {${token}}. Use {code}, {phone} or {amount}.`);
      continue;
    }
    if (token === "code" && channel.recipientType !== "merchant_code") {
      errors.push("{code} only works with a merchant code recipient.");
    }
    if (token === "phone" && channel.recipientType !== "phone") {
      errors.push("{phone} only works with a phone-number recipient.");
    }
  }

  if (/[{}]/.test(template.replace(/\{(code|phone|amount)\}/g, ""))) {
    if (!errors.some((e) => e.startsWith("Unknown placeholder") || e.includes("only works"))) {
      errors.push("Braces in the template must wrap {code}, {phone} or {amount}.");
    }
  }

  return errors;
}

export function isValidChannel(channel: UssdChannelDraft): boolean {
  return validateChannel(channel).length === 0;
}

/** Preview helper for the owner screen: shows raw USSD + QR payload at a sample amount. */
export function previewChannel(channel: UssdChannelDraft, amount = 5000) {
  const ussd = renderUssd(channel.template, channel, amount);
  return {
    amount,
    amountLabel: `${formatRwf(amount)} RWF`,
    ussd,
    payload: toTelPayload(ussd),
    errors: validateChannel(channel),
  };
}

/** Human summary of the recipient side of a channel. */
export function recipientSummary(recipientType: RecipientType): string {
  return recipientType === "merchant_code" ? "Merchant code" : "Phone number";
}
