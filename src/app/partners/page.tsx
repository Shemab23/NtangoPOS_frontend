import type { Metadata } from "next";
import { PartnersClient } from "@/components/partners/partners-client";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";
import { partnersContent } from "@/data/partners";

export const metadata: Metadata = {
  title: "Partner shops",
  description:
    "Browse partner shops in Rwanda: see real shelf prices in RWF, check stock by branch and whether a shop accepts online orders.",
  alternates: { canonical: "/partners" },
};

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function PartnersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = firstString(params.q).slice(0, 80);
  const onlineOnly = firstString(params.onlineOnly) === "1" || firstString(params.onlineOnly) === "true";

  return (
    <div className="flex min-h-dvh flex-col bg-plaster">
      <SiteHeader />
      <main id="main" className="flex-1">
        <PartnersClient initialQuery={q} initialOnlineOnly={onlineOnly} />
      </main>
      <SiteFooter />
      <p className="sr-only">{partnersContent.eyebrow}</p>
    </div>
  );
}
