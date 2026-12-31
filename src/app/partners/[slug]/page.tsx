import type { Metadata } from "next";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";
import { PartnerProfile } from "@/components/partners/partner-profile";
import { partnersContent } from "@/data/partners";
import { partnerLocation } from "@/lib/partners";
import { fetchServerPartner, getSiteUrl } from "@/lib/public-server";

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cleanSlug = decodeURIComponent(slug);
  const partner = await fetchServerPartner(cleanSlug);

  if (partner) {
    const location = partnerLocation(partner, "Rwanda");
    const description = `${partner.name} in ${location} — browse ${partner.productCount} products with live shelf prices in RWF on NtangoPOS.`;
    return {
      title: `${partner.name} — Partner Shop`,
      description,
      alternates: { canonical: `/partners/${partner.slug}` },
      openGraph: {
        title: `${partner.name} · NtangoPOS Partner Shop`,
        description,
        url: `/partners/${partner.slug}`,
        type: "website",
      },
    };
  }

  const readable = cleanSlug.replace(/[-_]+/g, " ").trim() || "Partner shop";
  const title = readable.replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    title: `${title} — Partner Shop`,
    description: partnersContent.subtitle,
  };
}

export default async function PartnerProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = decodeURIComponent(slug);
  const partner = await fetchServerPartner(cleanSlug);
  const siteUrl = getSiteUrl();

  const jsonLd = partner
    ? {
        "@context": "https://schema.org",
        "@type": "Store",
        name: partner.name,
        url: `${siteUrl}/partners/${partner.slug}`,
        telephone: partner.phone ?? undefined,
        address: {
          "@type": "PostalAddress",
          addressLocality: partnerLocation(partner, "Kigali"),
          addressCountry: "RW",
        },
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: `${partner.name} Catalogue`,
          itemListElement: partner.products.slice(0, 50).map((product) => ({
            "@type": "Offer",
            priceCurrency: "RWF",
            price: product.priceRwf,
            availability: Object.values(product.stockByBranch).some(
              (b) => b.inStock,
            )
              ? "https://schema.org"
              : "https://schema.org",
            itemOffered: {
              "@type": "Product",
              name: product.name,
              category: product.categoryName ?? undefined,
            },
          })),
        },
      }
    : null;

  return (
    <div className="flex min-h-dvh flex-col bg-plaster">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      ) : null}
      <SiteHeader />
      <main id="main" className="flex-1">
        <PartnerProfile slug={cleanSlug} initialPartner={partner} />
      </main>
      <SiteFooter />
    </div>
  );
}
