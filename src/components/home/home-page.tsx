import { HomeContact } from "./home-contact";
import { HomeFeatures } from "./home-features";
import { HomeHero } from "./home-hero";
import { HomePartners } from "./home-partners";
import { HomeSteps } from "./home-steps";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** The public marketing home page at `/`. */
export function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-plaster">
      <SiteHeader />
      <main id="main" className="flex-1">
        <HomeHero />
        <HomeFeatures />
        <HomeSteps />
        <HomePartners />
        <HomeContact />
      </main>
      <SiteFooter />
    </div>
  );
}
