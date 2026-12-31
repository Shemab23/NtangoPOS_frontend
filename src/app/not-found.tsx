"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-plaster px-6 py-12 text-center">
      <div className="relative w-full max-w-md rounded-[24px] border border-line bg-fresh-coat px-6 py-8">
        <span aria-hidden="true" className="absolute -right-px -top-px size-[62px] rounded-bl-[22px] bg-plaster" />
        <span
          aria-hidden="true"
          className="absolute right-2.5 top-2.5 grid size-10 place-items-center rounded-full bg-amber font-display text-sm font-extrabold text-ink"
        >
          404
        </span>
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-enamel-green">NtangoPOS</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink">
          This counter doesn&apos;t exist.
        </h1>
        <p className="mt-2 text-sm leading-snug text-muted">
          The page may have moved, or the link was mistyped. Head back to the home page, or open the till if you are on a
          shop device.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/" className={buttonClass("primary", "lg")}>
            Back to home
          </Link>
          <Link href="/till" className={buttonClass("secondary", "lg")}>
            Go to the till
          </Link>
        </div>
      </div>
    </main>
  );
}
