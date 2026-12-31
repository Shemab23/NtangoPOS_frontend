import { HomeFeatures_Loading } from "@/components/home/home-features";
import { HomeHero_Loading } from "@/components/home/home-hero";
import { HomeSteps_Loading } from "@/components/home/home-steps";
import { SiteFooter_Loading } from "@/components/home/site-footer";
import { SiteHeader_Loading } from "@/components/home/site-header";

/** Whole-page loading state for the public home page. */
export default function HomeLoading() {
  return (
    <div className="flex min-h-dvh flex-col bg-plaster" role="status" aria-live="polite">
      <SiteHeader_Loading />
      <main id="main" className="flex-1">
        <HomeHero_Loading />
        <HomeFeatures_Loading />
        <HomeSteps_Loading />
      </main>
      <SiteFooter_Loading />
      <span className="sr-only">Loading NtangoPOS</span>
    </div>
  );
}
