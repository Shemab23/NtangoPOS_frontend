import type { Metadata } from "next";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";
import { PartnerProfile } from "@/components/partners/partner-profile";
import { partnersContent } from "@/data/partners";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const readable = decodeURIComponent(slug).replace(/[-_]+/g, " ").trim() || "Partner shop";
  const title = readable.replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    title: `${title} — partner shop`,
    description: partnersContent.subtitle,
  };
}

export default async function PartnerProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="flex min-h-dvh flex-col bg-plaster">
      <SiteHeader />
      <main id="main" className="flex-1">
        <PartnerProfile slug={decodeURIComponent(slug)} />
      </main>
      <SiteFooter />
    </div>
  );
}
