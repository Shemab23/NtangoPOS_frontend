import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/karla";
import "./globals.css";
import { AppProviders } from "@/components/providers";
import { PosProvider } from "@/state/pos-store";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "NtangoPOS — Offline-first POS for Rwandan shops",
    template: "%s · NtangoPOS",
  },
  description:
    "Offline-ready point of sale for Rwandan shops: fast till, USSD-QR payments confirmed by a person, thermal receipts and a quiet owner desk.",
  applicationName: "NtangoPOS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NtangoPOS",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f5c3a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-plaster text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:border focus:border-ink focus:bg-fresh-coat focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-ink"
        >
          Skip to content
        </a>
        <AppProviders>
          <PosProvider>{children}</PosProvider>
        </AppProviders>
      </body>
    </html>
  );
}
