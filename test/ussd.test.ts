import { describe, expect, it } from "vitest";
import { previewChannel, renderUssd, toTelPayload, validateChannel, type UssdChannelDraft } from "@/lib/ussd";

const mtn: UssdChannelDraft = {
  label: "MTN MoMoPay",
  recipientType: "merchant_code",
  recipient: "123456",
  template: "*182*8*1*{code}*{amount}#",
  accountName: "NTANGO STAPLES LTD",
};

describe("USSD template rendering", () => {
  it("fills merchant code and amount", () => {
    expect(renderUssd("*182*8*1*{code}*{amount}#", mtn, 10165)).toBe("*182*8*1*123456*10165#");
  });

  it("supports phone-number templates", () => {
    const channel: UssdChannelDraft = {
      label: "MTN MoMo P2P",
      recipientType: "phone",
      recipient: "0788000000",
      template: "*182*1*1*{phone}*{amount}#",
      accountName: "NTANGO STAPLES LTD",
    };
    expect(renderUssd(channel.template, channel, 5000)).toBe("*182*1*1*0788000000*5000#");
  });

  it("leaves menu-driven codes and amount-less codes alone", () => {
    expect(renderUssd("*500#", mtn, 5000)).toBe("*500#");
    expect(renderUssd("*334*8*1*{code}#", { ...mtn, recipient: "100001" }, 5000)).toBe("*334*8*1*100001#");
  });
});

describe("QR tel: payload", () => {
  it("encodes # as %23 and leaves * raw", () => {
    expect(toTelPayload("*182*8*1*123456*10165#")).toBe("tel:*182*8*1*123456*10165%23");
    expect(toTelPayload("*500#")).toBe("tel:*500%23");
    expect(toTelPayload("  *334*8*1*100001#  ")).toBe("tel:*334*8*1*100001%23");
  });

  it("encodes every hash in a string", () => {
    expect(toTelPayload("*1#2#")).toBe("tel:*1%232%23");
  });
});

describe("channel validation", () => {
  it("accepts the shipped MTN, Airtel and BK templates", () => {
    expect(validateChannel(mtn)).toEqual([]);
    expect(validateChannel({ ...mtn, label: "Airtel Money", template: "*500#", recipient: "654321" })).toEqual([]);
    expect(validateChannel({ ...mtn, label: "BK Pay", template: "*334*8*1*{code}#", recipient: "100001" })).toEqual([]);
    expect(
      validateChannel({
        label: "MTN MoMo P2P",
        recipientType: "phone",
        recipient: "0788000000",
        template: "*182*1*1*{phone}*{amount}#",
        accountName: "NTANGO STAPLES LTD",
      }),
    ).toEqual([]);
  });

  it("requires label, account name, recipient and a *...# template", () => {
    const errors = validateChannel({ label: " ", recipientType: "merchant_code", recipient: "", template: "", accountName: "" });
    expect(errors).toContain("Give the channel a short label customers will recognise.");
    expect(errors).toContain("Recipient account name is required — cashiers must see it before scanning.");
    expect(errors).toContain("Merchant code is required.");
    expect(errors).toContain("Add the USSD template or menu code.");
    expect(errors).not.toContain("A USSD code starts with * and ends with #.");
    expect(validateChannel({ ...mtn, template: "182" })).toContain("A USSD code starts with * and ends with #.");
  });

  it("flags wrong placeholders for the recipient type", () => {
    const errors = validateChannel({ ...mtn, template: "*182*1*1*{phone}*{amount}#" });
    expect(errors).toContain("{phone} only works with a phone-number recipient.");
    expect(validateChannel({ ...mtn, template: "*182*8*1*{pin}#" }).some((e) => e.includes("{pin}"))).toBe(true);
  });

  it("rejects spaces, malformed phones and malformed merchant codes", () => {
    expect(validateChannel({ ...mtn, template: "*182 *8*#" }).some((e) => e.includes("Remove spaces"))).toBe(true);
    expect(
      validateChannel({
        label: "Phone wallet",
        recipientType: "phone",
        recipient: "0788abc",
        template: "*182*1*1*{phone}*{amount}#",
        accountName: "NTANGO STAPLES LTD",
      }).some((e) => e.includes("phone number in digits")),
    ).toBe(true);
    expect(validateChannel({ ...mtn, recipient: "12 34" })).toContain("Recipient must not contain spaces.");
    expect(validateChannel({ ...mtn, recipient: "ab" }).some((e) => e.includes("Merchant codes are 3–24"))).toBe(true);
  });
});

describe("channel preview", () => {
  it("renders a 5,000 RWF sample with raw USSD and tel payload", () => {
    const preview = previewChannel(mtn, 5000);
    expect(preview.amount).toBe(5000);
    expect(preview.amountLabel).toBe("5,000 RWF");
    expect(preview.ussd).toBe("*182*8*1*123456*5000#");
    expect(preview.payload).toBe("tel:*182*8*1*123456*5000%23");
    expect(preview.errors).toEqual([]);
  });

  it("defaults to 5,000 RWF and reports errors for incomplete drafts", () => {
    const preview = previewChannel({ ...mtn, template: "*182" });
    expect(preview.amount).toBe(5000);
    expect(preview.errors).toContain("A USSD code starts with * and ends with #.");
    // A menu code like *182# is a complete, valid template on its own.
    expect(previewChannel({ ...mtn, template: "*182#" }).errors).toEqual([]);
  });
});
