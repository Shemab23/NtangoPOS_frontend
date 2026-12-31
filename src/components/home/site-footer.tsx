import Link from "next/link";
import { Brand } from "@/components/brand";
import { homeFooter } from "@/data/home";

function FooterLink({ href, external, children }: { href: string; external?: boolean; children: React.ReactNode }) {
  const className = "text-sm font-semibold text-plaster/70 transition-colors hover:text-plaster";
  if (external || href.startsWith("#") || /^(https?:|mailto:|tel:)/.test(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-plaster">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Brand tone="light" />
          <p className="mt-3 text-sm leading-relaxed text-plaster/65">{homeFooter.note}</p>
          <p className="mt-2 text-xs font-bold uppercase tracking-[0.12em] text-amber-300">
            {homeFooter.brand} · {homeFooter.location}
          </p>
        </div>

        <div className="flex flex-col gap-4 md:items-end">
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 md:justify-end">
            {homeFooter.links.map((link) => (
              <FooterLink key={link.id} href={link.href} external={"external" in link ? link.external : false}>
                {link.label}
              </FooterLink>
            ))}
            <FooterLink href="/partners">Partner shops</FooterLink>
          </nav>
          <p className="max-w-md text-xs leading-relaxed text-plaster/45 md:text-right">{homeFooter.legal}</p>
        </div>
      </div>
    </footer>
  );
}

export function SiteFooter_Loading() {
  return (
    <footer className="bg-ink" aria-busy="true">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:justify-between">
        <div className="flex flex-col gap-3">
          <div className="h-9 w-36 animate-pulse rounded-[10px] bg-plaster/10" />
          <div className="h-4 w-64 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-3 w-40 animate-pulse rounded-full bg-plaster/10" />
        </div>
        <div className="flex flex-col gap-3 md:items-end">
          <div className="h-4 w-56 animate-pulse rounded-full bg-plaster/10" />
          <div className="h-3 w-72 animate-pulse rounded-full bg-plaster/10" />
        </div>
      </div>
      <span className="sr-only">Loading footer</span>
    </footer>
  );
}

/** Offline footer: the same footer, minus nothing — all links are static. */
export function SiteFooter_Offline() {
  return <SiteFooter />;
}
