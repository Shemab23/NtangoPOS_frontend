import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppProviders } from "@/components/providers";
import { HomePage } from "@/components/home/home-page";
import { HomeContact } from "@/components/home/home-contact";
import { HomeFeatures } from "@/components/home/home-features";
import { HomeSteps } from "@/components/home/home-steps";
import {
  HomePartnersView,
  HomePartners_Loading,
  HomePartners_Offline,
} from "@/components/home/home-partners";
import { HomeHero } from "@/components/home/home-hero";
import { homeContact, homeFeatures, homeHero, homeSteps } from "@/data/home";
import { partnerSummary } from "./fixtures";

function renderHome(node: React.ReactNode = <HomePage />): string {
  return renderToStaticMarkup(<AppProviders>{node}</AppProviders>);
}

describe("public home page", () => {
  const html = renderHome();

  it("has the top bar with Log In and Get NtangoPOS", () => {
    expect(html).toContain("Log In");
    expect(html).toContain('href="/login"');
    expect(html).toContain("Get NtangoPOS");
    expect(html).toContain('href="/#contact"');
  });

  it("keeps the exact hero headline, sub-headline and primary actions", () => {
    expect(html).toContain("Keep selling even when the internet drops.");
    expect(html).toContain(
      "A fast, offline-first POS for Rwandan shops. Ring up cash and USSD QR sales on any Android tablet or phone, track stock across branches, and print clean receipts.",
    );
    expect(html).toContain("Log In to Your Shop");
    expect(html).toContain("Contact to Get Set Up");
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="#contact"');
  });

  it("uses the R2 hero image with centred copy and keeps the message visible", () => {
    expect(html).toContain(homeHero.image.srcBetter);
    expect(html).toContain(homeHero.image.alt);
    // The overlay stays light: no near-solid dark scrim over the photo.
    expect(html).not.toContain("from-ink/90");
    expect(html).not.toContain("bg-ink/80");
    // The old static sample till card is gone from the marketing page.
    expect(html).not.toContain("Till preview");
    expect(html).not.toContain("USSD QR ready");
    expect(html).not.toContain("Offline Ready");
  });

  it("lists the four What You Get cards", () => {
    expect(html).toContain("What you get");
    for (const title of [
      "Works Offline First",
      "Fast USSD QR &amp; Cash Checkout",
      "Multi-Branch &amp; Staff PINs",
      "Thermal &amp; Browser Receipts",
    ]) {
      expect(html).toContain(title);
    }
    expect(homeFeatures.items).toHaveLength(4);
    // USSD card mentions the code, account name, QR and round-up detail.
    expect(html).toContain("recipient account name");
    expect(html).toContain("round-up to the next 100 RWF");
  });

  it("lists the three How to get started steps", () => {
    expect(html).toContain("How to get started");
    for (const title of [
      "Reach Out",
      "We Set Up Your Account",
      "Open &amp; Start Selling",
    ]) {
      expect(html).toContain(title);
    }
    expect(homeSteps.items).toHaveLength(3);
  });

  it("links the home page to the public partner directory", () => {
    expect(html).toContain("Browse partner shops");
    expect(html).toContain('href="/partners"');
    expect(html).toContain("Partner shops");
  });

  it("explains the personal setup and offers WhatsApp, call and email in the contact section", () => {
    expect(html).toContain('id="contact"');
    expect(html).toContain(
      "Accounts are set up personally for each shop—there is no self-registration.",
    );
    const whatsapp = `https://wa.me/${homeContact.actions[0]!.href.match(/\d+/)?.[0]}?text=${encodeURIComponent("Hi, I want to set up NtangoPOS for my shop")}`;
    expect(html).toContain(whatsapp.replace(/&/g, "&amp;"));
    // escaped attribute form
    expect(html).toContain(
      "https://wa.me/250788000000?text=Hi%2C%20I%20want%20to%20set%20up%20NtangoPOS%20for%20my%20shop",
    );
    expect(html).toContain('href="tel:+250788000000"');
    expect(html).toContain('href="mailto:hello@ntangopos.rw');
    expect(html).toContain(homeContact.image.srcBetter);
    // Visitors can report a bug or something that happened to a visiting client.
    expect(html).toContain("Report a bug or something that happened to a visiting client");
  });

  it("has the footer with the brand line and the Owner / Cashier Login link", () => {
    expect(html).toContain("Kigali, Rwanda");
    expect(html).toContain("Owner / Cashier Login");
    expect(html).toContain(
      "point-of-sale receipt, not an EBM/EIS fiscal invoice",
    );
  });

  it("does not render the old local till on the marketing home", () => {
    expect(html).not.toContain("Hold to confirm");
    expect(html).not.toContain("Pending tray");
  });
});

describe("home sections render on their own (actual + loading + offline)", () => {
  it("hero, features, steps and contact are self-contained", () => {
    expect(renderToStaticMarkup(<HomeHero />)).toContain(
      "Keep selling even when the internet drops.",
    );
    expect(renderToStaticMarkup(<HomeFeatures />)).toContain(
      "Works Offline First",
    );
    expect(renderToStaticMarkup(<HomeSteps />)).toContain("Reach Out");
    // The contact section includes the report form, which is wired to the API query client.
    expect(renderHome(<HomeContact />)).toContain(homeContact.notice);
  });

  it("partner band shows live shops, loading skeletons and an offline notice", () => {
    const view = renderToStaticMarkup(
      <HomePartnersView partners={[partnerSummary]} />,
    );
    expect(view).toContain("ANME Trading Group (Demo)");
    expect(view).toContain("Online orders open");
    expect(view).toContain('href="/partners/anme-trading-demo"');
    expect(renderToStaticMarkup(<HomePartnersView partners={[]} />)).toContain(
      "No partner shops are listed yet",
    );

    const loading = renderToStaticMarkup(<HomePartners_Loading />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("Browse partner shops");

    const offline = renderToStaticMarkup(
      <HomePartners_Offline partners={[partnerSummary]} />,
    );
    expect(offline).toContain("Live shop stock needs a connection.");
    expect(offline).toContain("ANME Trading Group (Demo)");
    expect(renderToStaticMarkup(<HomePartners_Offline />)).toContain(
      'href="/partners"',
    );
  });
});
