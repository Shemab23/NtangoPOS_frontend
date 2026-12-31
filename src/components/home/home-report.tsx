"use client";

// Bug / "something happened to a visiting client" report form shown in the
// home contact band. Posts to POST /api/public/contact-reports and stores the
// report for the platform team (no admin web route by design).

import { useState, type FormEvent } from "react";
import { useCreateContactReport } from "@/api/public";
import { apiErrorMessage } from "@/api/errors";
import type { ContactReportCategory } from "@/api/schemas";
import { Icon } from "@/components/icons";
import { Leave } from "@/components/motion";
import { Button, Field, Notice, cx, inputClass } from "@/components/ui";

const CATEGORIES: Array<{
  id: ContactReportCategory;
  label: string;
  hint: string;
}> = [
  {
    id: "bug",
    label: "Report a bug",
    hint: "Something on the site, till or dashboard is broken",
  },
  {
    id: "client_incident",
    label: "Something happened to a visiting client",
    hint: "A customer could not pay, got the wrong price or left unhappy",
  },
  { id: "setup", label: "Setup help", hint: "Getting your shop ready" },
  {
    id: "other",
    label: "Something else",
    hint: "Anything that does not fit above",
  },
];

export function ContactReportForm() {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ContactReportCategory>("bug");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shopName, setShopName] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const report = useCreateContactReport();
  const error = report.error ? apiErrorMessage(report.error) : "";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim().length < 5) return;
    try {
      await report.mutateAsync({
        category,
        name: name.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        shopName: shopName.trim() || undefined,
        pagePath:
          typeof window !== "undefined" ? window.location.pathname : undefined,
        message: message.trim(),
      });
      setSent(true);
      setMessage("");
    } catch {
      // error is surfaced through report.error
    }
  }

  const selected =
    CATEGORIES.find((entry) => entry.id === category) ?? CATEGORIES[0]!;

  return (
    <div className="mx-auto mt-8 max-w-3xl">
      <Leave show={!sent}>
        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setOpen((value) => !value);
              report.reset();
            }}
            aria-expanded={open}
            className="inline-flex items-center gap-2 rounded-full border border-plaster/30 bg-plaster/10 px-4 py-2 text-sm font-extrabold text-plaster transition-colors hover:bg-plaster/20"
          >
            <Icon name="alert" className="size-4" />
            Report a bug or something that happened to a visiting client
            <Icon
              name="chevron-down"
              className={cx(
                "size-4 transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
        </div>
      </Leave>

      <Leave show={open && !sent}>
        <form
          onSubmit={onSubmit}
          noValidate
          className="mt-4 rounded-[22px] border border-plaster/20 bg-fresh-coat/95 p-5 text-left text-ink shadow-[0_24px_60px_rgba(6,40,26,0.3)] backdrop-blur sm:p-6"
        >
          <fieldset>
            <legend className="text-sm font-extrabold text-ink">
              What happened?
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {CATEGORIES.map((entry) => {
                const active = entry.id === category;
                return (
                  <label
                    key={entry.id}
                    className={cx(
                      "flex cursor-pointer items-start gap-2.5 rounded-[14px] border px-3 py-2.5 transition-colors",
                      active
                        ? "border-enamel-500 bg-enamel-50"
                        : "border-line bg-plaster/60 hover:border-line-strong",
                    )}
                  >
                    <input
                      type="radio"
                      name="report-category"
                      className="mt-1 accent-enamel-green"
                      checked={active}
                      onChange={() => setCategory(entry.id)}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-extrabold leading-tight text-ink">
                        {entry.label}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold leading-snug text-muted">
                        {entry.hint}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Your name (optional)" htmlFor="report-name">
              <input
                id="report-name"
                className={inputClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                autoComplete="name"
              />
            </Field>
            <Field label="Shop name (optional)" htmlFor="report-shop">
              <input
                id="report-shop"
                className={inputClass}
                value={shopName}
                onChange={(event) => setShopName(event.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="Email (optional)" htmlFor="report-email">
              <input
                id="report-email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={160}
                autoComplete="email"
              />
            </Field>
            <Field label="Phone (optional)" htmlFor="report-phone">
              <input
                id="report-phone"
                type="tel"
                className={inputClass}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={40}
                autoComplete="tel"
              />
            </Field>
          </div>

          <div className="mt-3">
            <Field
              label={
                category === "client_incident"
                  ? "What happened to the client?"
                  : "Tell us what happened"
              }
              htmlFor="report-message"
              hint={selected.hint}
            >
              <textarea
                id="report-message"
                className={cx(inputClass, "min-h-[110px] py-2.5")}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                minLength={5}
                maxLength={4000}
                required
              />
            </Field>
          </div>

          {error ? (
            <div className="mt-3">
              <Notice tone="brick">{error}</Notice>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-muted">
              Goes straight to the NtangoPOS team. No account needed.
            </p>
            <Button
              type="submit"
              disabled={report.isPending || message.trim().length < 5}
              icon={<Icon name="arrow-right" className="size-4" />}
            >
              {report.isPending ? "Sending…" : "Send report"}
            </Button>
          </div>
        </form>
      </Leave>

      <Leave show={sent}>
        <div
          role="status"
          className="mx-auto mt-4 max-w-xl rounded-[18px] border border-amber-200/40 bg-fresh-coat/95 px-5 py-4 text-center text-ink shadow-[0_20px_50px_rgba(6,40,26,0.3)]"
        >
          <span className="mx-auto grid size-10 place-items-center rounded-full bg-enamel-100 text-enamel-800">
            <Icon name="check" className="size-5" />
          </span>
          <p className="mt-2 font-display text-lg font-extrabold">
            Report received.
          </p>
          <p className="mt-1 text-sm font-semibold text-muted">
            Thank you — the NtangoPOS team will follow up using the contact
            details you left.
          </p>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setOpen(false);
            }}
            className="mt-3 text-sm font-extrabold text-enamel-700 underline decoration-enamel-200 underline-offset-2 hover:text-enamel-900"
          >
            Send another report
          </button>
        </div>
      </Leave>
    </div>
  );
}
