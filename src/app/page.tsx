import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { homeHero } from "@/data/home";
import { getSiteUrl } from "@/lib/public-server";

export const metadata: Metadata = {
  title: "NtangoPOS — Keep selling even when the internet drops",
  description:
    "A fast, offline-first POS for Rwandan shops. Ring up cash and USSD QR sales on any Android tablet or phone, track stock across branches, and print clean receipts.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "NtangoPOS — Keep selling even when the internet drops",
    description:
      "Offline-first POS for Rwandan shops: fast cash and USSD QR checkout, multi-branch stock tracking, and thermal receipts.",
    url: "/",
    type: "website",
    images: [
      {
        url: homeHero.image.srcBetter,
        alt: homeHero.image.alt,
      },
    ],
  },
};

export default function Page() {
  const siteUrl = getSiteUrl();
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "NtangoPOS",
      url: siteUrl,
      areaServed: {
        "@type": "Country",
        name: "Rwanda",
      },
      address: {
        "@type": "PostalAddress",
        addressLocality: "Kigali",
        addressCountry: "RW",
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: "+250788000000",
        email: "hello@ntangopos.rw",
        contactType: "sales",
        availableLanguage: ["English", "Kinyarwanda", "French"],
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "NtangoPOS",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Android, Web, ChromeOS, iOS",
      offers: {
        "@type": "Offer",
        priceCurrency: "RWF",
        availability: "https://schema.org",
      },
      description:
        "Offline-first point-of-sale PWA for Rwandan retail shops supporting cash, USSD QR payments, multi-branch inventory, and thermal receipts.",
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <HomePage />
    </>
  );
}
